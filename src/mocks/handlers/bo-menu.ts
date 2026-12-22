/** Menu management, recipes & costing, and back-office settings. */
import { http, HttpResponse } from 'msw'
import type { MenuImage, MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import { backOfficeSettingsSchema } from '@/features/inventory/schemas/inventory.schema'
import { canConvert } from '@/features/inventory/lib/units'
import {
  categoryFormSchema,
  dealFormSchema,
  itemFormSchema,
  modifierGroupFormSchema,
  priceUpdateSchema,
  type AdminCategory,
  type BulkItemAction,
  type Channel,
  type ChannelPrices,
  type Deal,
  type DealRow,
  type MenuChange,
  type ModifierGroupRow,
  type PriceChangePreview,
  type PriceUpdateValues,
} from '@/features/menu-management/schemas/menu-admin.schema'
import {
  costMetrics,
  createsCycle,
  prepUnitCost,
  recipeCost,
  type CostContext,
} from '@/features/recipes/lib/costing'
import {
  prepFormSchema,
  recipeLineSchema,
  type ItemRecipe,
  type PrepCosting,
  type PrepItem,
  type RecipeLine,
} from '@/features/recipes/schemas/recipe.schema'
import { z } from 'zod'
import {
  adminItemRow,
  adminItemRows,
  adminOf,
  costingRows,
  defaultAdmin,
  publishItem,
  restoreSoldOut,
  vatOf,
} from '../back-office/menu'
import { costContext, dubaiDate, round2 } from '../back-office/stock'
import { db, persist } from '../db'
import { applyListQuery, audit, diff, fail, requirePermission, simulate, uid } from '../utils'

const api = (path: string) => `*/api${path}`

/* ─── Helpers ───────────────────────────────────────────────────────────── */

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body)
  if (result.success) return result.data
  const fieldErrors: Record<string, string> = {}
  for (const issue of result.error.issues) fieldErrors[issue.path.join('.')] ??= issue.message
  throw fail(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', fieldErrors)
}

const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || uid('x')

function uniqueId(base: string, taken: (id: string) => boolean) {
  let id = base
  for (let n = 2; taken(id); n++) id = `${base}-${n}`
  return id
}

function findItem(id: string) {
  const item = db.menu.items.find((i) => i.id === id)
  if (!item) throw fail(404, 'NOT_FOUND', 'Item not found.')
  return item
}

const toImage = (src: string, existing: MenuImage[]): MenuImage =>
  existing.find((i) => i.src === src) ?? { src, srcSet: '', blurDataUrl: '' }

/** Validates recipe lines against the ingredient and sub-recipe catalogue. */
function checkLines(lines: RecipeLine[], path: string) {
  const fieldErrors: Record<string, string> = {}
  lines.forEach((line, i) => {
    if (line.kind === 'ingredient') {
      const ing = db.bo.ingredients.find((x) => x.id === line.refId)
      if (!ing) fieldErrors[`${path}.${i}.refId`] = 'validation.required'
      else if (!canConvert(line.unit, ing.baseUnit))
        fieldErrors[`${path}.${i}.unit`] = 'validation.unitMismatch'
    } else {
      const prep = db.bo.preps.find((x) => x.id === line.refId)
      if (!prep) fieldErrors[`${path}.${i}.refId`] = 'validation.required'
      else if (!canConvert(line.unit, prep.yieldUnit))
        fieldErrors[`${path}.${i}.unit`] = 'validation.unitMismatch'
    }
  })
  if (Object.keys(fieldErrors).length)
    throw fail(422, 'VALIDATION_ERROR', 'Check the recipe lines.', fieldErrors)
}

const pricesOf = (item: MenuItem) => {
  const admin = adminOf(db.bo, item)
  return { base: admin.channelPrices, sizes: admin.sizePrices }
}

function applyRounding(value: number, rounding: PriceUpdateValues['rounding']) {
  if (rounding === 'whole') return Math.max(0, Math.round(value))
  if (rounding === 'half') return Math.max(0, Math.round(value * 2) / 2)
  return Math.max(0, round2(value))
}

function priceChanges(ids: string[], update: PriceUpdateValues): PriceChangePreview[] {
  const out: PriceChangePreview[] = []
  for (const id of ids) {
    const item = db.menu.items.find((i) => i.id === id)
    if (!item) continue
    const admin = adminOf(db.bo, item)
    const variants: {
      sizeId: string | null
      en: string | null
      ar: string | null
      prices: ChannelPrices
    }[] = item.sizes.length
      ? item.sizes.map((s) => ({
          sizeId: s.id,
          en: s.nameEn,
          ar: s.nameAr,
          prices: admin.sizePrices[s.id] ?? admin.channelPrices,
        }))
      : [{ sizeId: null, en: null, ar: null, prices: admin.channelPrices }]
    for (const v of variants)
      for (const channel of update.channels) {
        const before = v.prices[channel]
        const raw =
          update.mode === 'percent' ? before * (1 + update.value / 100) : before + update.value
        out.push({
          itemId: item.id,
          sizeId: v.sizeId,
          nameEn: item.nameEn,
          nameAr: item.nameAr,
          sizeNameEn: v.en,
          sizeNameAr: v.ar,
          channel,
          before,
          after: applyRounding(raw, update.rounding),
        })
      }
  }
  return out
}

function dealRow(deal: Deal): DealRow {
  const today = dubaiDate(Date.now())
  const priceOf = (itemId: string, sizeId: string | null) => {
    const item = db.menu.items.find((i) => i.id === itemId)
    if (!item) return 0
    return item.sizes.find((s) => s.id === sizeId)?.price ?? item.price
  }
  let regularPrice = 0
  let saving = 0
  if (deal.kind === 'combo') {
    regularPrice = round2(
      deal.components.reduce((s, c) => s + priceOf(c.itemId, c.sizeId) * c.qty, 0),
    )
    saving = round2(regularPrice - deal.price)
  } else if (deal.kind === 'bogo') {
    const cheapest = Math.min(...deal.itemIds.map((id) => priceOf(id, null)).filter((p) => p > 0))
    if (Number.isFinite(cheapest)) {
      regularPrice = round2(cheapest * (deal.buyQty + deal.getQty))
      saving = round2(cheapest * deal.getQty)
    }
  } else {
    const scope = db.menu.items.filter(
      (i) => deal.itemIds.includes(i.id) || deal.categoryIds.includes(i.categoryId),
    )
    regularPrice = scope.length ? round2(scope.reduce((s, i) => s + i.price, 0) / scope.length) : 0
    saving = round2((regularPrice * deal.discountPct) / 100)
  }
  const status: DealRow['status'] = !deal.isActive
    ? 'inactive'
    : deal.endsOn && deal.endsOn < today
      ? 'expired'
      : deal.startsOn && deal.startsOn > today
        ? 'scheduled'
        : 'active'
  return { ...deal, regularPrice, saving, status }
}

function prepCosting(prep: PrepItem, ctx: CostContext): PrepCosting {
  let unitCost = 0
  try {
    unitCost = prepUnitCost(prep.id, ctx)
  } catch {
    unitCost = 0
  }
  const usedBy =
    db.bo.recipes.filter((r) => r.lines.some((l) => l.kind === 'prep' && l.refId === prep.id))
      .length +
    db.bo.preps.filter((p) => p.lines.some((l) => l.kind === 'prep' && l.refId === prep.id)).length
  return { ...prep, batchCost: round2(unitCost * prep.yieldQty), unitCost, usedBy }
}

/* ─── Items ─────────────────────────────────────────────────────────────── */

const itemsListConfig = {
  search: (i: ReturnType<typeof adminItemRows>[number]) => [
    i.nameEn,
    i.nameAr,
    i.code,
    i.admin.barcode,
  ],
  filters: {
    category: {
      type: 'in' as const,
      get: (i: ReturnType<typeof adminItemRows>[number]) => i.categoryId,
    },
    tags: { type: 'in' as const, get: (i: ReturnType<typeof adminItemRows>[number]) => i.tags },
    station: {
      type: 'in' as const,
      get: (i: ReturnType<typeof adminItemRows>[number]) => i.station,
    },
    availability: {
      type: 'in' as const,
      get: (i: ReturnType<typeof adminItemRows>[number]) =>
        !i.admin.isVisible ? 'hidden' : i.isAvailable ? 'available' : 'soldOut',
    },
    costPct: {
      type: 'numberRange' as const,
      get: (i: ReturnType<typeof adminItemRows>[number]) => i.costPct,
    },
    price: {
      type: 'numberRange' as const,
      get: (i: ReturnType<typeof adminItemRows>[number]) => i.price,
    },
  },
  sorters: {
    name: (i: ReturnType<typeof adminItemRows>[number]) => i.nameEn,
    category: (i: ReturnType<typeof adminItemRows>[number]) =>
      db.menu.categories.findIndex((c) => c.id === i.categoryId),
    price: (i: ReturnType<typeof adminItemRows>[number]) => i.price,
    deliveryPrice: (i: ReturnType<typeof adminItemRows>[number]) => i.deliveryPrice,
    foodCost: (i: ReturnType<typeof adminItemRows>[number]) => i.foodCost,
    costPct: (i: ReturnType<typeof adminItemRows>[number]) => i.costPct,
    margin: (i: ReturnType<typeof adminItemRows>[number]) => i.margin,
    code: (i: ReturnType<typeof adminItemRows>[number]) => i.code,
  },
  defaultSort: [{ id: 'category', desc: false }],
}

const ITEM_AUDITED = [
  'nameEn',
  'nameAr',
  'categoryId',
  'price',
  'deliveryPrice',
  'isAvailable',
  'station',
  'code',
  'prepMinutes',
  'calories',
  'tags',
  'allergens',
] as const

const itemSnapshot = (item: MenuItem) => {
  const admin = adminOf(db.bo, item)
  return {
    ...Object.fromEntries(ITEM_AUDITED.map((k) => [k, item[k]])),
    takeawayPrice: admin.channelPrices.takeaway,
    aggregatorPrice: admin.channelPrices.aggregator,
    sizes: item.sizes.map((s) => `${s.nameEn} ${s.price}`),
    modifiers: admin.modifierLinks.map((l) => l.groupId),
    isVisible: admin.isVisible,
    branchIds: admin.branchIds,
    days: admin.days.map(String),
    soldOutUntil: admin.soldOutUntil,
    barcode: admin.barcode,
  } as Record<string, string | number | boolean | null | string[]>
}

const itemPayload = itemFormSchema.and(z.object({ images: z.array(z.string()) }))

function applyItemForm(item: MenuItem, values: z.infer<typeof itemPayload>) {
  const admin = adminOf(db.bo, item)
  const sizes = values.sizes.map((s, i) => ({
    id:
      s.id ||
      uniqueId(slugify(s.nameEn) || `size-${i + 1}`, (id) =>
        values.sizes.some((x, k) => k < i && x.id === id),
      ),
    nameEn: s.nameEn,
    nameAr: s.nameAr,
    price: s.prices.dineIn,
    deliveryPrice: s.prices.delivery,
    calories: s.calories,
  }))
  Object.assign(item, {
    nameEn: values.nameEn,
    nameAr: values.nameAr,
    descriptionEn: values.descriptionEn,
    descriptionAr: values.descriptionAr,
    images: values.images.map((src) => toImage(src, item.images)),
    categoryId: values.categoryId,
    tags: values.tags,
    allergens: values.allergens,
    calories: values.calories,
    prepMinutes: values.prepMinutes,
    station: values.station,
    code: values.code,
    isAvailable: values.soldOutUntil ? false : values.isAvailable,
    availability: values.timed ? values.availability : null,
    sizes,
  })
  Object.assign(admin, {
    channelPrices: values.prices,
    sizePrices: Object.fromEntries(sizes.map((s, i) => [s.id, values.sizes[i]!.prices])),
    barcode: values.barcode,
    branchIds: values.branchIds,
    days: [...values.days].sort(),
    soldOutUntil: values.soldOutUntil,
    modifierLinks: values.modifierLinks,
    isVisible: values.isVisible,
  })
  publishItem(db.bo, item)
}

function assertItemForm(values: z.infer<typeof itemPayload>, exceptId?: string) {
  const fieldErrors: Record<string, string> = {}
  if (!db.menu.categories.some((c) => c.id === values.categoryId))
    fieldErrors.categoryId = 'validation.required'
  if (db.menu.items.some((i) => i.code === values.code && i.id !== exceptId))
    fieldErrors.code = 'validation.itemCodeTaken'
  const keys = new Set<string>()
  values.modifierLinks.forEach((link, i) => {
    const group = db.bo.modifierGroups.find((g) => g.id === link.groupId)
    if (!group) fieldErrors[`modifierLinks.${i}.groupId`] = 'validation.required'
    else if (keys.has(group.key))
      fieldErrors[`modifierLinks.${i}.groupId`] = 'validation.duplicateGroup'
    else keys.add(group.key)
  })
  if (Object.keys(fieldErrors).length)
    throw fail(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', fieldErrors)
}

const pricesChanged = (before: ReturnType<typeof pricesOf>, after: ReturnType<typeof pricesOf>) =>
  JSON.stringify(before) !== JSON.stringify(after)

export const boMenuHandlers = [
  http.get(api('/menu-admin/items'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    if (restoreSoldOut(db)) persist()
    return HttpResponse.json(
      applyListQuery(adminItemRows(db), new URL(request.url), itemsListConfig),
    )
  }),

  http.get(api('/menu-admin/items/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    const item = findItem(String(params.id))
    return HttpResponse.json({
      item: adminItemRow(db, costContext(db.bo), item),
      recipes: db.bo.recipes.filter((r) => r.itemId === item.id),
    })
  }),

  http.post(api('/menu-admin/items'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.create')
    const values = parse(itemPayload, await request.json())
    assertItemForm(values)
    const id = uniqueId(slugify(values.nameEn), (x) => db.menu.items.some((i) => i.id === x))
    const item: MenuItem = {
      id,
      code: values.code,
      categoryId: values.categoryId,
      station: values.station,
      nameEn: values.nameEn,
      nameAr: values.nameAr,
      descriptionEn: '',
      descriptionAr: '',
      images: [],
      price: 0,
      deliveryPrice: 0,
      calories: 0,
      allergens: [],
      tags: [],
      prepMinutes: 10,
      isAvailable: true,
      availability: null,
      sizes: [],
      modifierGroups: [],
      popularity: 0,
      createdAt: new Date().toISOString(),
      isCombo: false,
    }
    db.bo.itemAdmin[id] = defaultAdmin(item)
    applyItemForm(item, values)
    const position = db.menu.items.findLastIndex((i) => i.categoryId === item.categoryId)
    db.menu.items.splice(position + 1, 0, item)
    db.bo.recipes.push(
      ...(item.sizes.length ? item.sizes.map((s) => s.id) : [null]).map((sizeId): ItemRecipe => ({
        id: uid('rcp'),
        itemId: id,
        sizeId,
        lines: [],
        steps: [],
        photo: null,
        updatedAt: new Date().toISOString(),
        updatedBy: user.id,
      })),
    )
    audit(user, 'created', 'menu', { id, label: item.nameEn }, [
      { field: 'name', before: null, after: item.nameEn },
      { field: 'price', before: null, after: item.price },
    ])
    persist()
    return HttpResponse.json(adminItemRow(db, costContext(db.bo), item), { status: 201 })
  }),

  http.patch(api('/menu-admin/items/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.edit')
    const item = findItem(String(params.id))
    const values = parse(itemPayload, await request.json())
    assertItemForm(values, item.id)
    const before = itemSnapshot(item)
    const pricesBefore = structuredClone(pricesOf(item))
    const draft = structuredClone(item)
    const adminBefore = structuredClone(adminOf(db.bo, item))
    applyItemForm(item, values)
    if (pricesChanged(pricesBefore, pricesOf(item)) && !requirePriceRight(request)) {
      Object.assign(item, draft)
      db.bo.itemAdmin[item.id] = adminBefore
      throw fail(403, 'FORBIDDEN', 'Missing permission: menu.changePrice')
    }
    // Keep a recipe per size
    const sizeIds = item.sizes.map((s) => s.id)
    if (sizeIds.length) {
      const base = db.bo.recipes.find((r) => r.itemId === item.id)
      for (const sizeId of sizeIds)
        if (!db.bo.recipes.some((r) => r.itemId === item.id && r.sizeId === sizeId))
          db.bo.recipes.push({
            ...structuredClone(base ?? { lines: [], steps: [], photo: null }),
            id: uid('rcp'),
            itemId: item.id,
            sizeId,
            updatedAt: new Date().toISOString(),
            updatedBy: user.id,
          } as ItemRecipe)
      db.bo.recipes = db.bo.recipes.filter(
        (r) => r.itemId !== item.id || (r.sizeId !== null && sizeIds.includes(r.sizeId)),
      )
    } else if (!db.bo.recipes.some((r) => r.itemId === item.id && r.sizeId === null)) {
      const base = db.bo.recipes.find((r) => r.itemId === item.id)
      db.bo.recipes = db.bo.recipes.filter((r) => r.itemId !== item.id)
      db.bo.recipes.push({
        id: uid('rcp'),
        itemId: item.id,
        sizeId: null,
        lines: base?.lines ?? [],
        steps: base?.steps ?? [],
        photo: base?.photo ?? null,
        updatedAt: new Date().toISOString(),
        updatedBy: user.id,
      })
    }
    const changes = diff(before, itemSnapshot(item), Object.keys(before))
    if (changes.length) audit(user, 'updated', 'menu', { id: item.id, label: item.nameEn }, changes)
    persist()
    return HttpResponse.json(adminItemRow(db, costContext(db.bo), item))
  }),

  http.delete(api('/menu-admin/items/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.delete')
    const item = findItem(String(params.id))
    db.menu.items = db.menu.items.filter((i) => i.id !== item.id)
    db.bo.recipes = db.bo.recipes.filter((r) => r.itemId !== item.id)
    delete db.bo.itemAdmin[item.id]
    audit(user, 'deleted', 'menu', { id: item.id, label: item.nameEn }, [
      { field: 'name', before: item.nameEn, after: null },
    ])
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(api('/menu-admin/items/price-preview'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    const body = (await request.json()) as { ids: string[]; update: unknown }
    const update = parse(priceUpdateSchema, body.update)
    return HttpResponse.json(priceChanges(body.ids ?? [], update))
  }),

  http.post(api('/menu-admin/items/bulk'), async ({ request }) => {
    await simulate('write')
    const body = (await request.json()) as { ids: string[]; action: BulkItemAction }
    const action = body.action
    const user = requirePermission(
      request,
      action.type === 'price' ? 'menu.changePrice' : 'menu.edit',
    )
    const items = db.menu.items.filter((i) => body.ids.includes(i.id))
    if (action.type === 'category') {
      if (!db.menu.categories.some((c) => c.id === action.categoryId))
        throw fail(422, 'VALIDATION_ERROR', 'Unknown category.')
      for (const item of items) {
        if (item.categoryId === action.categoryId) continue
        audit(user, 'updated', 'menu', { id: item.id, label: item.nameEn }, [
          { field: 'categoryId', before: item.categoryId, after: action.categoryId },
        ])
        item.categoryId = action.categoryId
      }
    } else if (action.type === 'availability') {
      for (const item of items) {
        if (item.isAvailable === action.isAvailable) continue
        audit(user, 'updated', 'menu', { id: item.id, label: item.nameEn }, [
          { field: 'isAvailable', before: item.isAvailable, after: action.isAvailable },
        ])
        item.isAvailable = action.isAvailable
        adminOf(db.bo, item).soldOutUntil = null
      }
    } else {
      const update = parse(priceUpdateSchema, action)
      const changes = priceChanges(body.ids, update)
      for (const item of items) {
        const admin = adminOf(db.bo, item)
        const mine = changes.filter((c) => c.itemId === item.id)
        for (const c of mine) {
          const target = c.sizeId
            ? (admin.sizePrices[c.sizeId] ??= { ...admin.channelPrices })
            : admin.channelPrices
          target[c.channel as Channel] = c.after
        }
        if (item.sizes.length) admin.channelPrices = { ...admin.sizePrices[item.sizes[0]!.id]! }
        publishItem(db.bo, item)
        audit(
          user,
          'updated',
          'menu',
          { id: item.id, label: item.nameEn },
          mine.map((c) => ({
            field: `${c.channel}${c.sizeNameEn ? ` · ${c.sizeNameEn}` : ''}`,
            before: c.before,
            after: c.after,
          })),
        )
      }
    }
    persist()
    return HttpResponse.json({ updated: items.length })
  }),

  http.put(api('/menu-admin/items/:id/recipes'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, ['menu.recipes', 'menu.edit'])
    const item = findItem(String(params.id))
    const body = parse(
      z.object({
        recipes: z.array(
          z.object({
            sizeId: z.string().nullable(),
            lines: z.array(recipeLineSchema),
            steps: z.array(z.string().max(400)),
            photo: z.string().nullable(),
          }),
        ),
      }),
      await request.json(),
    )
    body.recipes.forEach((r, i) => checkLines(r.lines, `recipes.${i}.lines`))
    const changes = []
    for (const next of body.recipes) {
      let recipe = db.bo.recipes.find((r) => r.itemId === item.id && r.sizeId === next.sizeId)
      if (!recipe) {
        recipe = {
          id: uid('rcp'),
          itemId: item.id,
          sizeId: next.sizeId,
          lines: [],
          steps: [],
          photo: null,
          updatedAt: '',
          updatedBy: null,
        }
        db.bo.recipes.push(recipe)
      }
      const before = recipe.lines.length
      recipe.lines = next.lines
      recipe.steps = next.steps.filter((s) => s.trim())
      recipe.photo = next.photo
      recipe.updatedAt = new Date().toISOString()
      recipe.updatedBy = user.id
      const size = item.sizes.find((s) => s.id === next.sizeId)
      changes.push({
        field: size ? `recipe · ${size.nameEn}` : 'recipe',
        before,
        after: next.lines.length,
      })
    }
    audit(user, 'updated', 'menu', { id: item.id, label: item.nameEn }, changes)
    persist()
    return HttpResponse.json(db.bo.recipes.filter((r) => r.itemId === item.id))
  }),

  http.get(api('/menu-admin/items/:id/history'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    const id = String(params.id)
    const out: MenuChange[] = []
    for (const entry of db.audit) {
      if (entry.module !== 'menu' || entry.record?.id !== id) continue
      const changes = entry.changes.length
        ? entry.changes
        : [{ field: '', before: null, after: null }]
      changes.forEach((c, i) =>
        out.push({
          id: `${entry.id}_${i}`,
          createdAt: entry.createdAt,
          actorName: entry.actor.name,
          action: entry.action,
          field: c.field,
          before: c.before,
          after: c.after,
        }),
      )
    }
    return HttpResponse.json(out)
  }),

  /* ─── Categories ─────────────────────────────────────────────────────── */

  http.get(api('/menu-admin/categories'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    return HttpResponse.json(categoryRows())
  }),

  http.post(api('/menu-admin/categories'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.create')
    const values = parse(categoryFormSchema, await request.json())
    const id = uniqueId(slugify(values.nameEn), (x) => db.menu.categories.some((c) => c.id === x))
    db.menu.categories.push({
      id,
      nameEn: values.nameEn,
      nameAr: values.nameAr,
      availability: values.timed ? values.availability : null,
    })
    db.bo.categoryAdmin[id] = {
      categoryId: id,
      isVisible: values.isVisible,
      branchIds: values.branchIds,
      image: values.image ? toImage(values.image, []) : null,
    }
    audit(user, 'created', 'menu', { id, label: values.nameEn }, [
      { field: 'category', before: null, after: values.nameEn },
    ])
    persist()
    return HttpResponse.json(
      categoryRows().find((c) => c.id === id),
      { status: 201 },
    )
  }),

  http.patch(api('/menu-admin/categories/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.edit')
    const category = db.menu.categories.find((c) => c.id === params.id)
    if (!category) throw fail(404, 'NOT_FOUND', 'Category not found.')
    const values = parse(categoryFormSchema, await request.json())
    const admin = (db.bo.categoryAdmin[category.id] ??= {
      categoryId: category.id,
      isVisible: true,
      branchIds: [],
      image: null,
    })
    const before = {
      nameEn: category.nameEn,
      nameAr: category.nameAr,
      isVisible: admin.isVisible,
      branchIds: admin.branchIds,
      availability: category.availability
        ? `${category.availability.from}–${category.availability.to}`
        : null,
    }
    category.nameEn = values.nameEn
    category.nameAr = values.nameAr
    category.availability = values.timed ? values.availability : null
    admin.isVisible = values.isVisible
    admin.branchIds = values.branchIds
    admin.image = values.image ? toImage(values.image, admin.image ? [admin.image] : []) : null
    const after = {
      nameEn: category.nameEn,
      nameAr: category.nameAr,
      isVisible: admin.isVisible,
      branchIds: admin.branchIds,
      availability: category.availability
        ? `${category.availability.from}–${category.availability.to}`
        : null,
    }
    const changes = diff(before, after, [
      'nameEn',
      'nameAr',
      'isVisible',
      'branchIds',
      'availability',
    ])
    if (changes.length)
      audit(user, 'updated', 'menu', { id: category.id, label: category.nameEn }, changes)
    persist()
    return HttpResponse.json(categoryRows().find((c) => c.id === category.id))
  }),

  http.post(api('/menu-admin/categories/reorder'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.edit')
    const { ids } = (await request.json()) as { ids: string[] }
    const position = new Map(ids.map((id, i) => [id, i]))
    db.menu.categories.sort((a, b) => (position.get(a.id) ?? 999) - (position.get(b.id) ?? 999))
    audit(user, 'updated', 'menu', { id: 'categories', label: 'Category order' }, [
      { field: 'order', before: null, after: ids },
    ])
    persist()
    return HttpResponse.json(categoryRows())
  }),

  http.delete(api('/menu-admin/categories/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.delete')
    const category = db.menu.categories.find((c) => c.id === params.id)
    if (!category) throw fail(404, 'NOT_FOUND', 'Category not found.')
    if (db.menu.items.some((i) => i.categoryId === category.id))
      throw fail(409, 'CATEGORY_NOT_EMPTY', 'Move or delete its items first.')
    db.menu.categories = db.menu.categories.filter((c) => c.id !== category.id)
    delete db.bo.categoryAdmin[category.id]
    audit(user, 'deleted', 'menu', { id: category.id, label: category.nameEn })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /* ─── Modifier groups ────────────────────────────────────────────────── */

  http.get(api('/menu-admin/modifier-groups'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    return HttpResponse.json(modifierRows())
  }),

  http.post(api('/menu-admin/modifier-groups'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.create')
    const values = parse(modifierGroupFormSchema, await request.json())
    values.options.forEach((o) => o.ingredients.length && checkLines(o.ingredients, 'options'))
    const id = uniqueId(values.key, (x) => db.bo.modifierGroups.some((g) => g.id === x))
    db.bo.modifierGroups.push({ id, ...values, options: withOptionIds(values.options) })
    audit(user, 'created', 'menu', { id, label: values.nameEn }, [
      { field: 'modifierGroup', before: null, after: values.nameEn },
    ])
    persist()
    return HttpResponse.json(
      modifierRows().find((g) => g.id === id),
      { status: 201 },
    )
  }),

  http.patch(api('/menu-admin/modifier-groups/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.edit')
    const group = db.bo.modifierGroups.find((g) => g.id === params.id)
    if (!group) throw fail(404, 'NOT_FOUND', 'Modifier group not found.')
    const values = parse(modifierGroupFormSchema, await request.json())
    values.options.forEach((o) => o.ingredients.length && checkLines(o.ingredients, 'options'))
    const before = {
      nameEn: group.nameEn,
      min: group.min,
      max: group.max,
      options: group.options.map((o) => `${o.nameEn} ${o.price}`),
    }
    Object.assign(group, values, { options: withOptionIds(values.options) })
    const after = {
      nameEn: group.nameEn,
      min: group.min,
      max: group.max,
      options: group.options.map((o) => `${o.nameEn} ${o.price}`),
    }
    for (const item of db.menu.items)
      if (db.bo.itemAdmin[item.id]?.modifierLinks.some((l) => l.groupId === group.id))
        publishItem(db.bo, item)
    const changes = diff(before, after, ['nameEn', 'min', 'max', 'options'])
    if (changes.length)
      audit(user, 'updated', 'menu', { id: group.id, label: group.nameEn }, changes)
    persist()
    return HttpResponse.json(modifierRows().find((g) => g.id === group.id))
  }),

  http.delete(api('/menu-admin/modifier-groups/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.delete')
    const group = db.bo.modifierGroups.find((g) => g.id === params.id)
    if (!group) throw fail(404, 'NOT_FOUND', 'Modifier group not found.')
    if (
      Object.values(db.bo.itemAdmin).some((a) =>
        a.modifierLinks.some((l) => l.groupId === group.id),
      )
    )
      throw fail(409, 'GROUP_IN_USE', 'Detach it from its items first.')
    db.bo.modifierGroups = db.bo.modifierGroups.filter((g) => g.id !== group.id)
    audit(user, 'deleted', 'menu', { id: group.id, label: group.nameEn })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /* ─── Deals ──────────────────────────────────────────────────────────── */

  http.get(api('/menu-admin/deals'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    return HttpResponse.json(db.bo.deals.map(dealRow))
  }),

  http.post(api('/menu-admin/deals'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.create')
    const values = parse(dealFormSchema, await request.json())
    const deal: Deal = {
      ...dealFromForm(values),
      id: uid('deal'),
      createdAt: new Date().toISOString(),
    }
    db.bo.deals.unshift(deal)
    audit(user, 'created', 'menu', { id: deal.id, label: deal.nameEn }, [
      { field: 'deal', before: null, after: deal.kind },
    ])
    persist()
    return HttpResponse.json(dealRow(deal), { status: 201 })
  }),

  http.patch(api('/menu-admin/deals/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.edit')
    const deal = db.bo.deals.find((d) => d.id === params.id)
    if (!deal) throw fail(404, 'NOT_FOUND', 'Offer not found.')
    const values = parse(dealFormSchema, await request.json())
    const before = { ...deal }
    Object.assign(deal, dealFromForm(values))
    const changes = diff(before, deal, [
      'nameEn',
      'isActive',
      'price',
      'discountPct',
      'startsOn',
      'endsOn',
    ])
    audit(user, 'updated', 'menu', { id: deal.id, label: deal.nameEn }, changes)
    persist()
    return HttpResponse.json(dealRow(deal))
  }),

  http.delete(api('/menu-admin/deals/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'menu.delete')
    const deal = db.bo.deals.find((d) => d.id === params.id)
    if (!deal) throw fail(404, 'NOT_FOUND', 'Offer not found.')
    db.bo.deals = db.bo.deals.filter((d) => d.id !== deal.id)
    audit(user, 'deleted', 'menu', { id: deal.id, label: deal.nameEn })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /* ─── Recipes & costing ──────────────────────────────────────────────── */

  http.get(api('/recipes/components'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    const ctx = costContext(db.bo)
    return HttpResponse.json([
      ...db.bo.ingredients
        .filter((i) => i.isActive)
        .map((i) => ({
          id: i.id,
          kind: 'ingredient' as const,
          nameEn: i.nameEn,
          nameAr: i.nameAr,
          unit: i.baseUnit,
          unitCost: i.avgCost,
          category: i.category,
        })),
      ...db.bo.preps.map((p) => {
        let unitCost = 0
        try {
          unitCost = prepUnitCost(p.id, ctx)
        } catch {
          /* a cycle costs nothing */
        }
        return {
          id: p.id,
          kind: 'prep' as const,
          nameEn: p.nameEn,
          nameAr: p.nameAr,
          unit: p.yieldUnit,
          unitCost,
          category: null,
        }
      }),
    ])
  }),

  http.get(api('/recipes/costing'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    const rows = costingRows(db)
    return HttpResponse.json(
      applyListQuery(rows, new URL(request.url), {
        search: (r) => [r.nameEn, r.nameAr, r.sizeNameEn, r.sizeNameAr],
        filters: {
          category: { type: 'in', get: (r) => r.categoryId },
          costPct: { type: 'numberRange', get: (r) => r.costPct },
          recipe: { type: 'in', get: (r) => (r.hasRecipe ? 'yes' : 'no') },
        },
        sorters: {
          name: (r) => r.nameEn,
          price: (r) => r.price,
          foodCost: (r) => r.foodCost,
          costPct: (r) => r.costPct,
          margin: (r) => r.margin,
        },
        defaultSort: [{ id: 'costPct', desc: true }],
      }),
    )
  }),

  http.get(api('/recipes/costing/summary'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    const rows = costingRows(db)
    const withCost = rows.filter((r) => r.costPct !== null && r.hasRecipe)
    const avg = (list: typeof rows) =>
      list.length
        ? Math.round((list.reduce((s, r) => s + (r.costPct ?? 0), 0) / list.length) * 10) / 10
        : 0
    return HttpResponse.json({
      avgCostPct: avg(withCost),
      aboveThreshold: withCost.filter((r) => r.costPct! > db.bo.settings.costThresholdPct).length,
      missingRecipes: rows.filter((r) => !r.hasRecipe).length,
      items: rows.length,
      byCategory: db.menu.categories.map((c) => {
        const list = withCost.filter((r) => r.categoryId === c.id)
        return {
          categoryId: c.id,
          nameEn: c.nameEn,
          nameAr: c.nameAr,
          avgCostPct: avg(list),
          maxCostPct: list.reduce((m, r) => Math.max(m, r.costPct ?? 0), 0),
          items: list.length,
        }
      }),
    })
  }),

  http.post(api('/recipes/what-if'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    const { changes } = (await request.json()) as {
      changes: { ingredientId: string; pct: number }[]
    }
    const base = costContext(db.bo)
    const factor = new Map(changes.map((c) => [c.ingredientId, 1 + c.pct / 100]))
    const ctx: CostContext = {
      prep: base.prep,
      ingredient: (id) => {
        const ing = base.ingredient(id)
        const f = factor.get(id)
        return ing && f ? { ...ing, avgCost: ing.avgCost * f } : ing
      },
    }
    const before = costingRows(db, base)
    const after = costingRows(db, ctx)
    const rows = before
      .map((b, i) => ({
        ...b,
        foodCostAfter: after[i]!.foodCost,
        costPctAfter: after[i]!.costPct,
        marginAfter: after[i]!.margin,
      }))
      .filter((r) => Math.abs(r.foodCostAfter - r.foodCost) >= 0.005)
      .sort(
        (a, b) =>
          (b.costPctAfter ?? 0) - (b.costPct ?? 0) - ((a.costPctAfter ?? 0) - (a.costPct ?? 0)),
      )
    return HttpResponse.json({
      rows,
      threshold: db.bo.settings.costThresholdPct,
      crossing: rows.filter(
        (r) =>
          (r.costPct ?? 0) <= db.bo.settings.costThresholdPct &&
          (r.costPctAfter ?? 0) > db.bo.settings.costThresholdPct,
      ).length,
    })
  }),

  http.get(api('/recipes/preps'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    const ctx = costContext(db.bo)
    return HttpResponse.json(
      applyListQuery(
        db.bo.preps.map((p) => prepCosting(p, ctx)),
        new URL(request.url),
        {
          search: (p) => [p.nameEn, p.nameAr],
          filters: { status: { type: 'in', get: (p) => (p.isActive ? 'active' : 'inactive') } },
          sorters: {
            name: (p) => p.nameEn,
            unitCost: (p) => p.unitCost,
            batchCost: (p) => p.batchCost,
            usedBy: (p) => p.usedBy,
          },
          defaultSort: [{ id: 'name', desc: false }],
        },
      ),
    )
  }),

  http.get(api('/recipes/preps/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'menu.view')
    const prep = db.bo.preps.find((p) => p.id === params.id)
    if (!prep) throw fail(404, 'NOT_FOUND', 'Sub-recipe not found.')
    const usedBy = [
      ...db.bo.recipes
        .filter((r) => r.lines.some((l) => l.kind === 'prep' && l.refId === prep.id))
        .map((r) => {
          const item = db.menu.items.find((i) => i.id === r.itemId)
          return {
            kind: 'item' as const,
            id: r.itemId,
            nameEn: item?.nameEn ?? r.itemId,
            nameAr: item?.nameAr ?? r.itemId,
          }
        }),
      ...db.bo.preps
        .filter((p) => p.lines.some((l) => l.kind === 'prep' && l.refId === prep.id))
        .map((p) => ({ kind: 'prep' as const, id: p.id, nameEn: p.nameEn, nameAr: p.nameAr })),
    ]
    return HttpResponse.json({ prep: prepCosting(prep, costContext(db.bo)), usedBy })
  }),

  http.post(api('/recipes/preps'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['menu.recipes', 'menu.edit'])
    const values = parse(prepFormSchema, await request.json())
    checkLines(values.lines, 'lines')
    const id = uniqueId(slugify(values.nameEn), (x) => db.bo.preps.some((p) => p.id === x))
    const prep: PrepItem = {
      id,
      ...values,
      steps: values.steps.map((s) => s.text).filter((s) => s.trim()),
      updatedAt: new Date().toISOString(),
    }
    db.bo.preps.push(prep)
    audit(user, 'created', 'menu', { id, label: prep.nameEn }, [
      { field: 'subRecipe', before: null, after: prep.nameEn },
    ])
    persist()
    return HttpResponse.json(prepCosting(prep, costContext(db.bo)), { status: 201 })
  }),

  http.patch(api('/recipes/preps/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, ['menu.recipes', 'menu.edit'])
    const prep = db.bo.preps.find((p) => p.id === params.id)
    if (!prep) throw fail(404, 'NOT_FOUND', 'Sub-recipe not found.')
    const values = parse(prepFormSchema, await request.json())
    checkLines(values.lines, 'lines')
    const ctx = costContext(db.bo)
    values.lines.forEach((l, i) => {
      if (l.kind === 'prep' && createsCycle(prep.id, l.refId, ctx))
        throw fail(422, 'VALIDATION_ERROR', 'A sub-recipe cannot use itself.', {
          [`lines.${i}.refId`]: 'validation.recipeCycle',
        })
    })
    const before = { yieldQty: prep.yieldQty, lines: prep.lines.length, nameEn: prep.nameEn }
    Object.assign(prep, values, {
      steps: values.steps.map((s) => s.text).filter((s) => s.trim()),
      updatedAt: new Date().toISOString(),
    })
    const changes = diff(
      before,
      { yieldQty: prep.yieldQty, lines: prep.lines.length, nameEn: prep.nameEn },
      ['nameEn', 'yieldQty', 'lines'],
    )
    audit(user, 'updated', 'menu', { id: prep.id, label: prep.nameEn }, changes)
    persist()
    return HttpResponse.json(prepCosting(prep, costContext(db.bo)))
  }),

  http.delete(api('/recipes/preps/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, ['menu.recipes', 'menu.delete'])
    const prep = db.bo.preps.find((p) => p.id === params.id)
    if (!prep) throw fail(404, 'NOT_FOUND', 'Sub-recipe not found.')
    if (prepCosting(prep, costContext(db.bo)).usedBy > 0)
      throw fail(409, 'PREP_IN_USE', 'Remove it from the recipes that use it first.')
    db.bo.preps = db.bo.preps.filter((p) => p.id !== prep.id)
    audit(user, 'deleted', 'menu', { id: prep.id, label: prep.nameEn })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /** Live cost of an unsaved recipe (the builder's cost panel). */
  http.post(api('/recipes/cost'), async ({ request }) => {
    await simulate('stream')
    requirePermission(request, 'menu.view')
    const body = (await request.json()) as { lines: RecipeLine[]; price?: number }
    const result = recipeCost(body.lines ?? [], costContext(db.bo))
    return HttpResponse.json({
      ...result,
      ...(body.price !== undefined ? costMetrics(result.total, body.price, vatOf(db)) : {}),
    })
  }),

  /* ─── Settings ───────────────────────────────────────────────────────── */

  http.get(api('/back-office/settings'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['menu.view', 'inventory.view', 'purchasing.view'])
    return HttpResponse.json({
      ...db.bo.settings,
      vatPercent: db.profile.vatPercent,
      pricesIncludeVat: db.profile.pricesIncludeVat,
    })
  }),

  http.patch(api('/back-office/settings'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, [
      'inventory.approve',
      'purchasing.approve',
      'menu.approve',
    ])
    const values = parse(backOfficeSettingsSchema, await request.json())
    const changes = diff(db.bo.settings, values, Object.keys(values) as (keyof typeof values)[])
    db.bo.settings = values
    audit(
      user,
      'updated',
      'inventory',
      { id: 'bo_settings', label: 'Back-office settings' },
      changes,
    )
    persist()
    return HttpResponse.json({
      ...db.bo.settings,
      vatPercent: db.profile.vatPercent,
      pricesIncludeVat: db.profile.pricesIncludeVat,
    })
  }),
]

function requirePriceRight(request: Request) {
  try {
    requirePermission(request, 'menu.changePrice')
    return true
  } catch {
    return false
  }
}

function withOptionIds<T extends { id: string; nameEn: string }>(options: T[]): T[] {
  const taken = new Set<string>()
  return options.map((o) => {
    const id = uniqueId(o.id || slugify(o.nameEn), (x) => taken.has(x))
    taken.add(id)
    return { ...o, id }
  })
}

function dealFromForm(values: z.infer<typeof dealFormSchema>): Omit<Deal, 'id' | 'createdAt'> {
  return {
    kind: values.kind,
    nameEn: values.nameEn,
    nameAr: values.nameAr,
    isActive: values.isActive,
    startsOn: values.startsOn || null,
    endsOn: values.endsOn || null,
    components: values.kind === 'combo' ? values.components : [],
    price: values.kind === 'combo' ? values.price : 0,
    buyQty: values.buyQty,
    getQty: values.getQty,
    itemIds: values.kind === 'combo' ? [] : values.itemIds,
    discountPct: values.kind === 'happyHour' ? values.discountPct : 0,
    categoryIds: values.kind === 'happyHour' ? values.categoryIds : [],
    days: values.kind === 'combo' ? [] : values.days,
    window: values.kind === 'happyHour' && values.timed ? values.window : null,
  }
}

function categoryRows(): AdminCategory[] {
  return db.menu.categories.map((c, position) => {
    const admin = db.bo.categoryAdmin[c.id]
    return {
      ...c,
      isVisible: admin?.isVisible ?? true,
      branchIds: admin?.branchIds ?? [],
      image: admin?.image ?? null,
      position,
      itemsCount: db.menu.items.filter((i) => i.categoryId === c.id).length,
    }
  })
}

function modifierRows(): ModifierGroupRow[] {
  return db.bo.modifierGroups.map((g) => ({
    ...g,
    usedBy: db.menu.items
      .filter((i) => db.bo.itemAdmin[i.id]?.modifierLinks.some((l) => l.groupId === g.id))
      .map((i) => ({ id: i.id, nameEn: i.nameEn, nameAr: i.nameAr })),
  }))
}
