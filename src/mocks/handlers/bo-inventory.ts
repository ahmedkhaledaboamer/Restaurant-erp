/** Inventory: stock, ingredients, stores, adjustments, transfers, usage, alerts, counts, waste. */
import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import {
  adjustmentFormSchema,
  ingredientFormSchema,
  transferFormSchema,
  type Ingredient,
  type StockRow,
  type StockTransfer,
} from '@/features/inventory/schemas/inventory.schema'
import { convertQty, roundQty } from '@/features/inventory/lib/units'
import { explodeRecipe } from '@/features/recipes/lib/costing'
import {
  countFormSchema,
  type StockCount,
  type StockCountRow,
} from '@/features/stock-count/schemas/count.schema'
import {
  wasteFormSchema,
  type WasteReport,
  type WasteRow,
} from '@/features/waste/schemas/waste.schema'
import { defaultModifierLines } from '../back-office/menu'
import {
  adjustStock,
  costContext,
  dubaiDate,
  homeStore,
  issuePriority,
  issueStock,
  nextId,
  nextNumber,
  onHand,
  receiveStock,
  recipeFor,
  round2,
} from '../back-office/stock'
import {
  computeAlerts,
  expandMovement,
  priceHistory,
  recipeUsage,
  stockRows,
  stockSummary,
  syncAlertNotifications,
  syncSales,
  usageReport,
  userName,
} from '../back-office/views'
import { db, persist } from '../db'
import { applyListQuery, audit, fail, requirePermission, simulate } from '../utils'

const api = (path: string) => `*/api${path}`

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body)
  if (result.success) return result.data
  const fieldErrors: Record<string, string> = {}
  for (const issue of result.error.issues) fieldErrors[issue.path.join('.')] ??= issue.message
  throw fail(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', fieldErrors)
}

/** POS sales reach the stock lazily, whenever the back office is looked at. */
function sync() {
  const changed = syncSales(db)
  if (syncAlertNotifications(db) || changed) persist()
}

function findIngredient(id: string) {
  const ing = db.bo.ingredients.find((i) => i.id === id)
  if (!ing) throw fail(404, 'NOT_FOUND', 'Ingredient not found.')
  return ing
}

function findStore(id: string) {
  const store = db.bo.stores.find((s) => s.id === id)
  if (!store)
    throw fail(422, 'VALIDATION_ERROR', 'Unknown store.', { storeId: 'validation.required' })
  return store
}

/** Converts an entered quantity to the ingredient's stock unit. */
function toStock(
  ing: Ingredient,
  qty: number,
  unit: Parameters<typeof convertQty>[1],
  field = 'qty',
) {
  try {
    return convertQty(qty, unit, ing.baseUnit)
  } catch {
    throw fail(422, 'VALIDATION_ERROR', 'Unit does not match the ingredient.', {
      [field]: 'validation.unitMismatch',
    })
  }
}

const branchStoreIds = (url: URL) => {
  const raw = url.searchParams.get('store')
  return raw ? raw.split(',') : null
}

const stockConfig = {
  search: (r: StockRow) => [r.nameEn, r.nameAr, r.sku],
  filters: {
    category: { type: 'in' as const, get: (r: StockRow) => r.category },
    status: { type: 'in' as const, get: (r: StockRow) => r.status },
    storage: { type: 'in' as const, get: (r: StockRow) => r.storage },
    supplier: { type: 'in' as const, get: (r: StockRow) => r.defaultSupplierId },
    active: { type: 'in' as const, get: (r: StockRow) => (r.isActive ? 'yes' : 'no') },
  },
  sorters: {
    name: (r: StockRow) => r.nameEn,
    sku: (r: StockRow) => r.sku,
    category: (r: StockRow) => r.category,
    onHand: (r: StockRow) => r.onHand,
    value: (r: StockRow) => r.value,
    avgCost: (r: StockRow) => r.avgCost,
    minStock: (r: StockRow) => r.minStock,
    status: (r: StockRow) => ['out', 'low', 'expiring', 'ok'].indexOf(r.status),
    nearestExpiry: (r: StockRow) => r.nearestExpiry,
  },
  defaultSort: [
    { id: 'status', desc: false },
    { id: 'name', desc: false },
  ],
}

const countRow = (c: StockCount): StockCountRow => {
  const { lines, ...rest } = c
  return {
    ...rest,
    linesCount: lines.length,
    countedCount: lines.filter((l) => l.countedQty !== null).length,
    varianceValue: round2(
      lines.reduce(
        (s, l) => s + (l.countedQty === null ? 0 : (l.countedQty - l.systemQty) * l.unitCost),
        0,
      ),
    ),
  }
}

const wasteRow = (w: (typeof db.bo.waste)[number]): WasteRow => {
  if (w.kind === 'item') {
    const item = db.menu.items.find((i) => i.id === w.itemId)
    const size = item?.sizes.find((s) => s.id === w.sizeId)
    return {
      ...w,
      nameEn: `${item?.nameEn ?? w.itemId}${size ? ` · ${size.nameEn}` : ''}`,
      nameAr: `${item?.nameAr ?? w.itemId}${size ? ` · ${size.nameAr}` : ''}`,
    }
  }
  const ing = db.bo.ingredients.find((i) => i.id === w.ingredientId)
  return { ...w, nameEn: ing?.nameEn ?? '—', nameAr: ing?.nameAr ?? '—' }
}

export const boInventoryHandlers = [
  /* ─── Stock ───────────────────────────────────────────────────────────── */

  http.get(api('/inventory/stock'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'inventory.view')
    sync()
    const url = new URL(request.url)
    return HttpResponse.json(
      applyListQuery(stockRows(db, { storeIds: branchStoreIds(url) }), url, stockConfig),
    )
  }),

  http.get(api('/inventory/summary'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'inventory.view')
    sync()
    return HttpResponse.json(
      stockSummary(stockRows(db, { storeIds: branchStoreIds(new URL(request.url)) })),
    )
  }),

  http.get(api('/inventory/lookups'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['inventory.view', 'purchasing.view', 'suppliers.view', 'menu.view'])
    return HttpResponse.json({
      stores: db.bo.stores,
      suppliers: db.bo.suppliers.map((s) => ({
        id: s.id,
        nameEn: s.nameEn,
        nameAr: s.nameAr,
        paymentTerms: s.paymentTerms,
        isActive: s.isActive,
      })),
      ingredients: db.bo.ingredients.map((i) => ({
        id: i.id,
        sku: i.sku,
        nameEn: i.nameEn,
        nameAr: i.nameAr,
        category: i.category,
        baseUnit: i.baseUnit,
        purchaseUnit: i.purchaseUnit,
        purchaseFactor: i.purchaseFactor,
        avgCost: i.avgCost,
        lastPrice: i.lastPrice,
        defaultSupplierId: i.defaultSupplierId,
        isActive: i.isActive,
      })),
      branches: db.branches.map((b) => ({ id: b.id, nameEn: b.nameEn, nameAr: b.nameAr })),
    })
  }),

  http.get(api('/inventory/ingredients/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'inventory.view')
    sync()
    const ing = findIngredient(String(params.id))
    const row = stockRows(db).find((r) => r.id === ing.id)!
    return HttpResponse.json({
      ingredient: row,
      batches: db.bo.batches
        .filter((b) => b.ingredientId === ing.id)
        .sort((a, b) => (a.expiryDate ?? '9999').localeCompare(b.expiryDate ?? '9999')),
      priceHistory: priceHistory(db.bo, ing.id),
      usedIn: recipeUsage(db, ing.id),
    })
  }),

  http.get(api('/inventory/ingredients/:id/movements'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'inventory.view')
    const id = String(params.id)
    const list = db.bo.movements.filter((m) => m[2] === id).map((m) => expandMovement(db, m))
    return HttpResponse.json(
      applyListQuery(list, new URL(request.url), {
        search: (m) => [m.reference?.label, m.reason, m.userName],
        filters: {
          type: { type: 'in', get: (m) => m.type },
          store: { type: 'in', get: (m) => m.storeId },
          date: { type: 'dateRange', get: (m) => m.createdAt },
        },
        sorters: { createdAt: (m) => m.createdAt, qty: (m) => m.qty, value: (m) => m.value },
        defaultSort: [{ id: 'createdAt', desc: true }],
      }),
    )
  }),

  http.post(api('/inventory/ingredients'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'inventory.create')
    const values = parse(ingredientFormSchema, await request.json())
    if (db.bo.ingredients.some((i) => i.sku.toLowerCase() === values.sku.toLowerCase()))
      throw fail(409, 'SKU_TAKEN', 'SKU already in use.', { sku: 'validation.skuTaken' })
    const now = new Date().toISOString()
    const ing: Ingredient = {
      ...values,
      id: nextId(db.bo, 'ing_'),
      avgCost: roundQty(values.lastPrice / values.purchaseFactor, 6),
      createdAt: now,
      updatedAt: now,
    }
    db.bo.ingredients.push(ing)
    audit(user, 'created', 'inventory', { id: ing.id, label: ing.nameEn }, [
      { field: 'sku', before: null, after: ing.sku },
    ])
    persist()
    return HttpResponse.json(ing, { status: 201 })
  }),

  http.patch(api('/inventory/ingredients/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'inventory.edit')
    const ing = findIngredient(String(params.id))
    const values = parse(ingredientFormSchema, await request.json())
    if (
      db.bo.ingredients.some(
        (i) => i.id !== ing.id && i.sku.toLowerCase() === values.sku.toLowerCase(),
      )
    )
      throw fail(409, 'SKU_TAKEN', 'SKU already in use.', { sku: 'validation.skuTaken' })
    if (values.baseUnit !== ing.baseUnit && onHand(db.bo, ing.id) !== 0)
      throw fail(409, 'UNIT_LOCKED', 'The stock unit cannot change while there is stock.', {
        baseUnit: 'validation.unitLocked',
      })
    const before = { ...ing }
    Object.assign(ing, values, { updatedAt: new Date().toISOString() })
    const fields = [
      'nameEn',
      'sku',
      'category',
      'purchaseUnit',
      'purchaseFactor',
      'minStock',
      'reorderQty',
      'defaultSupplierId',
      'lastPrice',
      'shelfLifeDays',
      'storage',
      'isActive',
    ] as const
    const changes = fields
      .filter((f) => before[f] !== ing[f])
      .map((f) => ({ field: f, before: before[f], after: ing[f] }))
    if (changes.length)
      audit(user, 'updated', 'inventory', { id: ing.id, label: ing.nameEn }, changes)
    persist()
    return HttpResponse.json(ing)
  }),

  /* ─── Stores ──────────────────────────────────────────────────────────── */

  http.post(api('/inventory/stores'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'inventory.edit')
    const values = parse(
      z.object({
        nameEn: z.string().trim().min(2, 'validation.minChars2').max(40),
        nameAr: z.string().trim().min(2, 'validation.minChars2').max(40),
        kind: z.enum(['main', 'kitchen', 'bar', 'freezer']),
        branchId: z.string().min(1, 'validation.required'),
        isActive: z.boolean(),
      }),
      await request.json(),
    )
    const store = { id: nextId(db.bo, 'st_'), ...values }
    db.bo.stores.push(store)
    audit(user, 'created', 'inventory', { id: store.id, label: store.nameEn })
    persist()
    return HttpResponse.json(store, { status: 201 })
  }),

  /* ─── Adjustments ─────────────────────────────────────────────────────── */

  http.post(api('/inventory/adjustments'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'inventory.adjustStock')
    const values = parse(adjustmentFormSchema, await request.json())
    const ing = findIngredient(values.ingredientId)
    findStore(values.storeId)
    const qty = toStock(ing, values.qty, values.unit)
    const before = onHand(db.bo, ing.id, [values.storeId])
    if (values.direction === 'out' && qty > before + 1e-6)
      throw fail(422, 'VALIDATION_ERROR', 'Not enough stock in this store.', {
        qty: 'validation.notEnoughStock',
      })
    const now = Date.now()
    const number = nextNumber(db.bo, 'ADJ', now)
    adjustStock(
      db.bo,
      {
        ingredientId: ing.id,
        storeId: values.storeId,
        delta: values.direction === 'in' ? qty : -qty,
        type: 'adjustment',
      },
      {
        at: now,
        userId: user.id,
        ref: { kind: 'adjustment', id: number, label: number },
        reason: values.note.trim() ? `${values.reason}:${values.note.trim()}` : values.reason,
      },
    )
    audit(user, 'adjusted', 'inventory', { id: ing.id, label: ing.nameEn }, [
      { field: 'qty', before, after: onHand(db.bo, ing.id, [values.storeId]) },
      { field: 'reason', before: null, after: values.reason },
      ...(values.note.trim() ? [{ field: 'note', before: null, after: values.note.trim() }] : []),
    ])
    persist()
    return HttpResponse.json(
      { number, onHand: onHand(db.bo, ing.id, [values.storeId]) },
      { status: 201 },
    )
  }),

  /* ─── Transfers ───────────────────────────────────────────────────────── */

  http.get(api('/inventory/transfers'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'inventory.view')
    return HttpResponse.json(
      applyListQuery(
        db.bo.transfers.map((t) => ({ ...t, createdByName: userName(db, t.createdBy) })),
        new URL(request.url),
        {
          search: (t) => [t.number, t.note],
          filters: {
            status: { type: 'in', get: (t) => t.status },
            from: { type: 'in', get: (t) => t.fromStoreId },
            to: { type: 'in', get: (t) => t.toStoreId },
            date: { type: 'dateRange', get: (t) => t.createdAt },
          },
          sorters: { number: (t) => t.number, createdAt: (t) => t.createdAt },
          defaultSort: [{ id: 'createdAt', desc: true }],
        },
      ),
    )
  }),

  http.post(api('/inventory/transfers'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['inventory.create', 'inventory.edit'])
    const body = (await request.json()) as { send?: boolean }
    const values = parse(transferFormSchema, body)
    findStore(values.fromStoreId)
    findStore(values.toStoreId)
    const now = Date.now()
    const transfer: StockTransfer = {
      id: nextId(db.bo, 'trf'),
      number: nextNumber(db.bo, 'TRF', now),
      fromStoreId: values.fromStoreId,
      toStoreId: values.toStoreId,
      status: 'draft',
      lines: values.lines.map((l, i) => {
        const ing = findIngredient(l.ingredientId)
        return {
          ingredientId: ing.id,
          qty: toStock(ing, l.qty, l.unit, `lines.${i}.qty`),
          receivedQty: null,
        }
      }),
      note: values.note,
      createdAt: new Date(now).toISOString(),
      createdBy: user.id,
      sentAt: null,
      receivedAt: null,
      receivedBy: null,
    }
    // Send first: a failed stock check must not leave a stray draft behind.
    if (body.send) sendTransfer(transfer, user.id)
    db.bo.transfers.unshift(transfer)
    audit(
      user,
      body.send ? 'sent' : 'created',
      'inventory',
      { id: transfer.id, label: transfer.number },
      [{ field: 'lines', before: null, after: transfer.lines.length }],
    )
    persist()
    return HttpResponse.json(transfer, { status: 201 })
  }),

  http.post(api('/inventory/transfers/:id/:action'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, ['inventory.create', 'inventory.edit'])
    const transfer = db.bo.transfers.find((t) => t.id === params.id)
    if (!transfer) throw fail(404, 'NOT_FOUND', 'Transfer not found.')
    const action = String(params.action)
    if (action === 'send') {
      if (transfer.status !== 'draft') throw fail(409, 'INVALID_STATE', 'Only drafts can be sent.')
      sendTransfer(transfer, user.id)
      audit(user, 'sent', 'inventory', { id: transfer.id, label: transfer.number })
    } else if (action === 'receive') {
      if (transfer.status !== 'sent')
        throw fail(409, 'INVALID_STATE', 'Only sent transfers can be received.')
      const { lines } = (await request.json()) as {
        lines: { ingredientId: string; receivedQty: number }[]
      }
      const now = Date.now()
      for (const line of transfer.lines) {
        const got = Math.max(
          0,
          lines.find((l) => l.ingredientId === line.ingredientId)?.receivedQty ?? line.qty,
        )
        line.receivedQty = roundQty(got)
        const ing = findIngredient(line.ingredientId)
        receiveStock(
          db.bo,
          {
            ingredientId: ing.id,
            storeId: transfer.toStoreId,
            qty: got,
            unitCost: ing.avgCost,
            source: transfer.number,
            type: 'transfer_in',
            updateAverage: false,
          },
          {
            at: now,
            userId: user.id,
            ref: { kind: 'transfer', id: transfer.id, label: transfer.number },
          },
        )
      }
      transfer.status = 'received'
      transfer.receivedAt = new Date(now).toISOString()
      transfer.receivedBy = user.id
      const short = transfer.lines.filter((l) => (l.receivedQty ?? 0) < l.qty - 1e-6)
      audit(
        user,
        'received',
        'inventory',
        { id: transfer.id, label: transfer.number },
        short.map((l) => ({ field: l.ingredientId, before: l.qty, after: l.receivedQty })),
      )
    } else if (action === 'cancel') {
      if (transfer.status !== 'draft')
        throw fail(409, 'INVALID_STATE', 'Only drafts can be cancelled.')
      transfer.status = 'cancelled'
      audit(user, 'cancelled', 'inventory', { id: transfer.id, label: transfer.number })
    } else throw fail(404, 'NOT_FOUND', 'Unknown action.')
    persist()
    return HttpResponse.json(transfer)
  }),

  /* ─── Theoretical vs actual, alerts ───────────────────────────────────── */

  http.get(api('/inventory/usage'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'inventory.view')
    sync()
    const url = new URL(request.url)
    return HttpResponse.json(
      usageReport(
        db,
        url.searchParams.get('from') ?? undefined,
        url.searchParams.get('to') ?? undefined,
      ),
    )
  }),

  http.get(api('/inventory/alerts'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['inventory.view', 'purchasing.view'])
    sync()
    return HttpResponse.json(computeAlerts(db))
  }),

  http.post(api('/inventory/alerts/read'), async ({ request }) => {
    await simulate('write')
    requirePermission(request, ['inventory.view', 'purchasing.view'])
    const { ids } = (await request.json()) as { ids?: string[] }
    const current = computeAlerts(db).map((a) => a.id)
    const read = new Set(db.bo.alertsRead.filter((id) => current.includes(id)))
    for (const id of ids ?? current) read.add(id)
    db.bo.alertsRead = [...read]
    syncAlertNotifications(db)
    persist()
    return HttpResponse.json({ read: db.bo.alertsRead.length })
  }),

  /* ─── Stock counts ────────────────────────────────────────────────────── */

  http.get(api('/stock-counts'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'inventory.view')
    return HttpResponse.json(
      applyListQuery(
        db.bo.counts.map(countRow).map((c) => ({ ...c, createdByName: userName(db, c.createdBy) })),
        new URL(request.url),
        {
          search: (c) => [c.number, c.name],
          filters: {
            status: { type: 'in', get: (c) => c.status },
            type: { type: 'in', get: (c) => c.type },
            date: { type: 'dateRange', get: (c) => c.createdAt },
          },
          sorters: {
            createdAt: (c) => c.createdAt,
            number: (c) => c.number,
            varianceValue: (c) => c.varianceValue,
          },
          defaultSort: [{ id: 'createdAt', desc: true }],
        },
      ),
    )
  }),

  http.get(api('/stock-counts/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'inventory.view')
    const count = db.bo.counts.find((c) => c.id === params.id)
    if (!count) throw fail(404, 'NOT_FOUND', 'Count not found.')
    // Blind counts: counters must not see the system quantity until the count is submitted
    const systemHidden = count.blind && count.status === 'inProgress'
    return HttpResponse.json({
      ...count,
      lines: systemHidden ? count.lines.map((l) => ({ ...l, systemQty: 0 })) : count.lines,
      systemHidden,
      createdByName: userName(db, count.createdBy),
      approvedByName: userName(db, count.approvedBy),
    })
  }),

  http.post(api('/stock-counts'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['inventory.count', 'inventory.edit'])
    const values = parse(countFormSchema, await request.json())
    values.storeIds.forEach(findStore)
    sync()
    const now = Date.now()
    const lines: StockCount['lines'] = []
    for (const ing of db.bo.ingredients) {
      if (!ing.isActive) continue
      if (
        values.type === 'partial' &&
        values.categories.length &&
        !values.categories.includes(ing.category)
      )
        continue
      const home = homeStore(
        db.bo,
        ing,
        db.bo.stores.find((s) => s.id === values.storeIds[0])!.branchId,
      ).id
      for (const storeId of values.storeIds) {
        const systemQty = onHand(db.bo, ing.id, [storeId])
        if (systemQty === 0 && storeId !== home) continue
        lines.push({
          ingredientId: ing.id,
          storeId,
          systemQty,
          countedQty: null,
          unitCost: ing.avgCost,
        })
      }
    }
    if (!lines.length)
      throw fail(422, 'VALIDATION_ERROR', 'Nothing to count with these filters.', {
        categories: 'validation.nothingToCount',
      })
    const count: StockCount = {
      id: nextId(db.bo, 'cnt'),
      number: nextNumber(db.bo, 'CNT', now),
      name: values.name,
      type: values.type,
      template: values.template,
      storeIds: values.storeIds,
      categories: values.type === 'partial' ? values.categories : [],
      blind: values.blind,
      status: 'inProgress',
      lines,
      createdBy: user.id,
      createdAt: new Date(now).toISOString(),
      submittedAt: null,
      approvedBy: null,
      approvedAt: null,
    }
    db.bo.counts.unshift(count)
    audit(user, 'created', 'inventory', { id: count.id, label: count.number }, [
      { field: 'lines', before: null, after: lines.length },
    ])
    persist()
    return HttpResponse.json(count, { status: 201 })
  }),

  http.patch(api('/stock-counts/:id/lines'), async ({ request, params }) => {
    await simulate('write')
    requirePermission(request, ['inventory.count', 'inventory.edit'])
    const count = db.bo.counts.find((c) => c.id === params.id)
    if (!count) throw fail(404, 'NOT_FOUND', 'Count not found.')
    if (count.status !== 'inProgress') throw fail(409, 'INVALID_STATE', 'This count is closed.')
    const { lines } = (await request.json()) as {
      lines: { ingredientId: string; storeId: string; countedQty: number | null }[]
    }
    for (const update of lines) {
      const line = count.lines.find(
        (l) => l.ingredientId === update.ingredientId && l.storeId === update.storeId,
      )
      if (line)
        line.countedQty =
          update.countedQty === null ? null : Math.max(0, roundQty(update.countedQty))
    }
    persist()
    return HttpResponse.json(countRow(count))
  }),

  http.post(api('/stock-counts/:id/:action'), async ({ request, params }) => {
    await simulate('write')
    const action = String(params.action)
    const user = requirePermission(
      request,
      action === 'approve' ? 'inventory.approve' : ['inventory.count', 'inventory.edit'],
    )
    const count = db.bo.counts.find((c) => c.id === params.id)
    if (!count) throw fail(404, 'NOT_FOUND', 'Count not found.')
    if (action === 'submit') {
      if (count.status !== 'inProgress') throw fail(409, 'INVALID_STATE', 'This count is closed.')
      if (count.lines.some((l) => l.countedQty === null))
        throw fail(422, 'COUNT_INCOMPLETE', 'Count every line before submitting.')
      count.status = 'submitted'
      count.submittedAt = new Date().toISOString()
      audit(user, 'updated', 'inventory', { id: count.id, label: count.number }, [
        { field: 'status', before: 'inProgress', after: 'submitted' },
      ])
    } else if (action === 'approve') {
      if (count.status !== 'submitted')
        throw fail(409, 'INVALID_STATE', 'Only submitted counts can be approved.')
      const now = Date.now()
      let value = 0
      for (const line of count.lines) {
        if (line.countedQty === null) continue
        const delta = roundQty(line.countedQty - line.systemQty)
        value += delta * line.unitCost
        adjustStock(
          db.bo,
          { ingredientId: line.ingredientId, storeId: line.storeId, delta, type: 'count_variance' },
          { at: now, userId: user.id, ref: { kind: 'count', id: count.id, label: count.number } },
        )
      }
      count.status = 'approved'
      count.approvedBy = user.id
      count.approvedAt = new Date(now).toISOString()
      audit(user, 'approved', 'inventory', { id: count.id, label: count.number }, [
        { field: 'varianceValue', before: null, after: round2(value) },
      ])
    } else if (action === 'reopen') {
      if (count.status !== 'submitted')
        throw fail(409, 'INVALID_STATE', 'Only submitted counts can be reopened.')
      count.status = 'inProgress'
      count.submittedAt = null
    } else if (action === 'cancel') {
      if (count.status === 'approved')
        throw fail(409, 'INVALID_STATE', 'Approved counts cannot be cancelled.')
      count.status = 'cancelled'
      audit(user, 'cancelled', 'inventory', { id: count.id, label: count.number })
    } else throw fail(404, 'NOT_FOUND', 'Unknown action.')
    persist()
    return HttpResponse.json(countRow(count))
  }),

  /* ─── Waste ───────────────────────────────────────────────────────────── */

  http.get(api('/waste'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'inventory.view')
    return HttpResponse.json(
      applyListQuery(db.bo.waste.map(wasteRow), new URL(request.url), {
        search: (w) => [w.nameEn, w.nameAr, w.note],
        filters: {
          reason: { type: 'in', get: (w) => w.reason },
          kind: { type: 'in', get: (w) => w.kind },
          store: { type: 'in', get: (w) => w.storeId },
          date: { type: 'dateRange', get: (w) => w.createdAt },
          cost: { type: 'numberRange', get: (w) => w.cost },
        },
        sorters: { createdAt: (w) => w.createdAt, cost: (w) => w.cost, name: (w) => w.nameEn },
        defaultSort: [{ id: 'createdAt', desc: true }],
      }),
    )
  }),

  http.get(api('/waste/report'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'inventory.view')
    const url = new URL(request.url)
    const from = url.searchParams.get('dateFrom') ?? dubaiDate(Date.now() - 29 * 86_400_000)
    const to = url.searchParams.get('dateTo') ?? dubaiDate(Date.now())
    const rows = db.bo.waste.map(wasteRow).filter((w) => {
      const d = dubaiDate(Date.parse(w.createdAt))
      return d >= from && d <= to
    })
    const byReason = new Map<string, { cost: number; count: number }>()
    const byDay = new Map<string, number>()
    const byName = new Map<string, { id: string; nameEn: string; nameAr: string; cost: number }>()
    for (const w of rows) {
      const r = byReason.get(w.reason) ?? { cost: 0, count: 0 }
      r.cost += w.cost
      r.count++
      byReason.set(w.reason, r)
      const d = dubaiDate(Date.parse(w.createdAt))
      byDay.set(d, (byDay.get(d) ?? 0) + w.cost)
      const key = w.ingredientId ?? w.itemId ?? w.id
      const n = byName.get(key) ?? { id: key, nameEn: w.nameEn, nameAr: w.nameAr, cost: 0 }
      n.cost += w.cost
      byName.set(key, n)
    }
    const days: { date: string; cost: number }[] = []
    for (let d = from; d <= to; d = dubaiDate(Date.parse(`${d}T12:00:00+04:00`) + 86_400_000))
      days.push({ date: d, cost: round2(byDay.get(d) ?? 0) })
    const report: WasteReport = {
      totalCost: round2(rows.reduce((s, w) => s + w.cost, 0)),
      entries: rows.length,
      byReason: [...byReason]
        .map(([reason, v]) => ({
          reason: reason as WasteReport['byReason'][number]['reason'],
          cost: round2(v.cost),
          count: v.count,
        }))
        .sort((a, b) => b.cost - a.cost),
      byDay: days,
      byIngredient: [...byName.values()]
        .map((n) => ({ ...n, cost: round2(n.cost) }))
        .sort((a, b) => b.cost - a.cost)
        .slice(0, 10),
    }
    return HttpResponse.json(report)
  }),

  http.post(api('/waste'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['inventory.waste', 'inventory.create'])
    const values = parse(wasteFormSchema, await request.json())
    const store = findStore(values.storeId)
    sync()
    const now = Date.now()
    const id = nextId(db.bo, 'w')
    const meta = {
      at: now,
      userId: user.id,
      ref: { kind: 'waste' as const, id, label: values.reason },
      reason: values.reason,
    }
    let cost = 0
    let qty = values.qty
    let unit: string = values.unit
    if (values.kind === 'ingredient') {
      const ing = findIngredient(values.ingredientId!)
      qty = toStock(ing, values.qty, values.unit)
      unit = ing.baseUnit
      issueStock(db.bo, { ingredientId: ing.id, qty, storeIds: [store.id], type: 'waste' }, meta)
      cost = qty * ing.avgCost
    } else {
      const item = db.menu.items.find((i) => i.id === values.itemId)
      if (!item)
        throw fail(422, 'VALIDATION_ERROR', 'Unknown item.', { itemId: 'validation.required' })
      unit = 'portion'
      const recipe = recipeFor(db.bo, item.id, values.sizeId)
      const lines = [...(recipe?.lines ?? []), ...defaultModifierLines(db.bo, item.id)]
      if (!lines.length)
        throw fail(422, 'NO_RECIPE', 'This item has no recipe yet.', {
          itemId: 'validation.noRecipe',
        })
      const ctx = costContext(db.bo)
      for (const [ingredientId, used] of explodeRecipe(lines, ctx, qty)) {
        const ing = findIngredient(ingredientId)
        const priority = issuePriority(db.bo, ing, store.branchId)
        issueStock(
          db.bo,
          {
            ingredientId,
            qty: used,
            storeIds: [store.id, ...priority.filter((s) => s !== store.id)],
            type: 'waste',
          },
          meta,
        )
        cost += used * ing.avgCost
      }
    }
    const entry = {
      id,
      kind: values.kind,
      ingredientId: values.kind === 'ingredient' ? values.ingredientId : null,
      itemId: values.kind === 'item' ? values.itemId : null,
      sizeId: values.kind === 'item' ? values.sizeId : null,
      storeId: store.id,
      qty: roundQty(qty, 3),
      unit,
      reason: values.reason,
      note: values.note,
      photo: values.photo,
      cost: round2(cost),
      createdBy: user.id,
      createdAt: new Date(now).toISOString(),
    }
    db.bo.waste.unshift(entry)
    const row = wasteRow(entry)
    audit(user, 'created', 'inventory', { id, label: `Waste · ${row.nameEn}` }, [
      { field: 'qty', before: null, after: entry.qty },
      { field: 'reason', before: null, after: entry.reason },
      { field: 'cost', before: null, after: entry.cost },
    ])
    persist()
    return HttpResponse.json(row, { status: 201 })
  }),
]

function sendTransfer(transfer: StockTransfer, userId: string) {
  const now = Date.now()
  for (const line of transfer.lines) {
    const available = onHand(db.bo, line.ingredientId, [transfer.fromStoreId])
    if (line.qty > available + 1e-6)
      throw fail(422, 'VALIDATION_ERROR', 'Not enough stock in the source store.', {
        lines: 'validation.notEnoughStock',
      })
  }
  for (const line of transfer.lines)
    issueStock(
      db.bo,
      {
        ingredientId: line.ingredientId,
        qty: line.qty,
        storeIds: [transfer.fromStoreId],
        type: 'transfer_out',
      },
      { at: now, userId, ref: { kind: 'transfer', id: transfer.id, label: transfer.number } },
    )
  transfer.status = 'sent'
  transfer.sentAt = new Date(now).toISOString()
}
