import { http, HttpResponse } from 'msw'
import type { z } from 'zod'
import type { DeliveryZone } from '@/features/customer-menu/schemas/menu.schema'
import {
  appearanceSchema,
  channelsConfigSchema,
  type ConfigSection,
  DATA_ENTITIES,
  type DataEntity,
  type ImportResult,
  kitchenConfigSchema,
  notificationPrefsSchema,
  receiptLayoutSchema,
  type ZoneFormValues,
  zoneFormSchema,
} from '@/features/settings/schemas/system-config.schema'
import { db, persist } from '../db'
import { publicConfig, runtimeConfig, systemConfig } from '../system-config'
import { audit, currentUser, diff, fail, requirePermission, simulate, uid } from '../utils'

const api = (path: string) => `*/api${path}`

const SECTION_SCHEMAS: Record<ConfigSection, z.ZodTypeAny> = {
  receipt: receiptLayoutSchema,
  kitchen: kitchenConfigSchema,
  channels: channelsConfigSchema,
  notifications: notificationPrefsSchema,
  appearance: appearanceSchema,
}

const SECTION_LABELS: Record<ConfigSection, string> = {
  receipt: 'Receipt layout',
  kitchen: 'Kitchen stations & printers',
  channels: 'Order channels & payments',
  notifications: 'Notification preferences',
  appearance: 'Brand & appearance',
}

function parse<S extends z.ZodTypeAny>(schema: S, body: unknown): z.output<S> {
  const result = schema.safeParse(body)
  if (result.success) return result.data
  const fieldErrors: Record<string, string> = {}
  for (const issue of result.error.issues) fieldErrors[issue.path.join('.')] ??= issue.message
  throw fail(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', fieldErrors)
}

const isSection = (value: unknown): value is ConfigSection =>
  typeof value === 'string' && value in SECTION_SCHEMAS

const toZone = (v: ZoneFormValues, id: string): DeliveryZone => ({
  id,
  nameEn: v.nameEn,
  nameAr: v.nameAr,
  branchId: v.branchId,
  fee: v.fee,
  minOrder: v.minOrder,
  freeDeliveryOver: v.freeDeliveryOver,
  etaMinutes: [v.etaMin, v.etaMax],
})

const ZONE_FIELDS: (keyof DeliveryZone)[] = [
  'nameEn',
  'nameAr',
  'branchId',
  'fee',
  'minOrder',
  'freeDeliveryOver',
  'etaMinutes',
]

function assertBranch(branchId: string) {
  if (!db.branches.some((b) => b.id === branchId))
    throw fail(422, 'VALIDATION_ERROR', 'Unknown branch.', { branchId: 'validation.required' })
}

const zoneInUse = (id: string) =>
  Object.values(db.shop.addresses).some((list) => list.some((a) => a.zoneId === id))

export const systemConfigHandlers = [
  /* ─── Settings record ─────────────────────────────────────────────────── */

  http.get(api('/settings/config'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'settings.view')
    return HttpResponse.json(systemConfig())
  }),

  http.put(api('/settings/config/:section'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'settings.edit')
    if (!isSection(params.section)) throw fail(404, 'NOT_FOUND', 'Unknown settings section.')
    const section = params.section
    const values = parse(SECTION_SCHEMAS[section], await request.json()) as never
    const config = systemConfig()
    const before = config[section] as object
    const changes = diff(before, values as object, Object.keys(values) as never[])
    config[section] = values
    config.updatedAt = new Date().toISOString()
    if (changes.length)
      audit(
        actor,
        'updated',
        'settings',
        { id: `settings_${section}`, label: SECTION_LABELS[section] },
        changes,
      )
    persist()
    return HttpResponse.json(config)
  }),

  /** POS, KDS and receipts read the parts they need (any signed-in user). */
  http.get(api('/config/runtime'), async ({ request }) => {
    await simulate()
    currentUser(request)
    return HttpResponse.json(runtimeConfig())
  }),

  http.get(api('/public/config'), async () => {
    await simulate()
    return HttpResponse.json(publicConfig())
  }),

  /* ─── Delivery zones (the storefront and POS read db.shop.zones) ──────── */

  http.get(api('/settings/delivery-zones'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'settings.view')
    return HttpResponse.json(db.shop.zones)
  }),

  http.post(api('/settings/delivery-zones'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'settings.edit')
    const values = parse(zoneFormSchema, await request.json())
    assertBranch(values.branchId)
    const zone = toZone(values, uid('zone'))
    db.shop.zones.push(zone)
    audit(actor, 'created', 'settings', { id: zone.id, label: `Delivery zone ${zone.nameEn}` })
    persist()
    return HttpResponse.json(zone, { status: 201 })
  }),

  http.patch(api('/settings/delivery-zones/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'settings.edit')
    const index = db.shop.zones.findIndex((z) => z.id === params.id)
    if (index < 0) throw fail(404, 'ZONE_NOT_FOUND', 'Delivery zone not found.')
    const values = parse(zoneFormSchema, await request.json())
    assertBranch(values.branchId)
    const before = db.shop.zones[index]!
    const after = toZone(values, before.id)
    db.shop.zones[index] = after
    audit(
      actor,
      'updated',
      'settings',
      { id: after.id, label: `Delivery zone ${after.nameEn}` },
      diff(before, after, ZONE_FIELDS),
    )
    persist()
    return HttpResponse.json(after)
  }),

  http.delete(api('/settings/delivery-zones/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'settings.edit')
    const zone = db.shop.zones.find((z) => z.id === params.id)
    if (!zone) throw fail(404, 'ZONE_NOT_FOUND', 'Delivery zone not found.')
    if (zoneInUse(zone.id))
      throw fail(409, 'ZONE_IN_USE', 'Customers have saved addresses in this zone.')
    if (db.shop.zones.length === 1)
      throw fail(409, 'ZONE_LAST', 'Keep at least one delivery zone, or turn delivery off.')
    db.shop.zones = db.shop.zones.filter((z) => z.id !== zone.id)
    audit(actor, 'deleted', 'settings', { id: zone.id, label: `Delivery zone ${zone.nameEn}` })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /* ─── Data tools: CSV import (validated and counted, nothing is changed) ─ */

  http.post(api('/settings/data/:entity/import'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'settings.edit')
    const entity = params.entity as DataEntity
    if (!DATA_ENTITIES.includes(entity)) throw fail(404, 'NOT_FOUND', 'Unknown data set.')
    const body = (await request.json()) as { rows?: unknown; keyField?: string }
    if (!Array.isArray(body.rows) || body.rows.length === 0)
      throw fail(422, 'IMPORT_EMPTY', 'There are no valid rows to import.')
    if (body.rows.length > 5000)
      throw fail(422, 'IMPORT_TOO_LARGE', 'Import at most 5,000 rows at a time.')
    const existing = existingKeys(entity)
    const keyField = body.keyField ?? ''
    let created = 0
    let updated = 0
    let skipped = 0
    const seen = new Set<string>()
    for (const row of body.rows as Record<string, unknown>[]) {
      const key = String(row[keyField] ?? '')
        .trim()
        .toLowerCase()
      if (key && seen.has(key)) {
        skipped++
        continue
      }
      if (key) seen.add(key)
      if (key && existing.has(key)) updated++
      else created++
    }
    const result: ImportResult = {
      received: body.rows.length,
      created,
      updated,
      skipped,
      simulated: true,
    }
    audit(
      actor,
      'imported',
      'settings',
      { id: `import_${entity}`, label: `CSV import · ${entity}` },
      [{ field: 'rows', before: null, after: body.rows.length }],
    )
    return HttpResponse.json(result)
  }),
]

/** Matching keys of the records an import would update rather than create. */
function existingKeys(entity: DataEntity): Set<string> {
  const lower = (v: string | undefined | null) => (v ?? '').trim().toLowerCase()
  switch (entity) {
    case 'menuItems':
      return new Set(db.menu.items.map((i) => lower((i as { code?: string }).code ?? i.id)))
    case 'ingredients':
      return new Set((db.bo?.ingredients ?? []).map((i) => lower(i.sku)))
    case 'customers':
      return new Set(db.shop.customers.map((c) => lower(c.phone)))
    case 'suppliers':
      return new Set((db.bo?.suppliers ?? []).map((s) => lower(s.trn ?? s.nameEn)))
  }
}
