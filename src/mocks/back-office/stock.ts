/**
 * The stock engine shared by the seed and the mock API. Stock lives in batches per store;
 * every change is a movement; valuation uses the weighted average cost (WAC) of the
 * ingredient, which only purchases change.
 */
import type {
  Ingredient,
  MovementType,
  ReferenceKind,
  StockBatch,
  Store,
} from '@/features/inventory/schemas/inventory.schema'
import { roundQty } from '@/features/inventory/lib/units'
import { weightedAverageCost } from '@/features/inventory/lib/stock-math'
import { explodeRecipe, type CostContext } from '@/features/recipes/lib/costing'
import type { RecipeLine } from '@/features/recipes/schemas/recipe.schema'
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import type { BackOfficeDb, MovementRec } from './types'

export const DAY = 86_400_000
const DUBAI = 4 * 3_600_000

/** yyyy-MM-dd in Asia/Dubai */
export const dubaiDate = (ms: number) => new Date(ms + DUBAI).toISOString().slice(0, 10)
/** Epoch ms of 00:00 Dubai on a yyyy-MM-dd date */
export const dayStart = (date: string) => Date.parse(`${date}T00:00:00+04:00`)
export const addDays = (date: string, days: number) => dubaiDate(dayStart(date) + days * DAY + 1)

export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100

/* ─── Numbering ─────────────────────────────────────────────────────────── */

export type DocPrefix = 'PO' | 'GRN' | 'TRF' | 'CNT' | 'PAY' | 'RET' | 'ADJ' | 'WST'

/** PO-2512-0042 */
export function nextNumber(bo: BackOfficeDb, prefix: DocPrefix, at: number) {
  const n = (bo.seq[prefix] ?? 0) + 1
  bo.seq[prefix] = n
  const d = dubaiDate(at)
  return `${prefix}-${d.slice(2, 4)}${d.slice(5, 7)}-${String(n).padStart(4, '0')}`
}

export function nextId(bo: BackOfficeDb, prefix: string) {
  const n = (bo.seq[`#${prefix}`] ?? 0) + 1
  bo.seq[`#${prefix}`] = n
  return `${prefix}${n.toString(36)}`
}

/* ─── Lookups ───────────────────────────────────────────────────────────── */

export function ingredientOf(bo: BackOfficeDb, id: string): Ingredient | undefined {
  return bo.ingredients.find((i) => i.id === id)
}

export function storesOf(bo: BackOfficeDb, branchId?: string | null): Store[] {
  return bo.stores.filter((s) => !branchId || s.branchId === branchId)
}

/** Where deliveries of an ingredient go: frozen → freezer, drinks & packaging → bar, else main. */
export function homeStore(bo: BackOfficeDb, ing: Ingredient, branchId: string): Store {
  const stores = storesOf(bo, branchId).filter((s) => s.isActive)
  const kind =
    ing.storage === 'frozen'
      ? 'freezer'
      : ing.category === 'beverages' || ing.category === 'packaging'
        ? 'bar'
        : 'main'
  return stores.find((s) => s.kind === kind) ?? stores.find((s) => s.kind === 'main') ?? stores[0]!
}

/** Stores sales and kitchen waste draw from, in order: kitchen, then the home store, then the rest. */
export function issuePriority(bo: BackOfficeDb, ing: Ingredient, branchId: string): string[] {
  const stores = storesOf(bo, branchId)
  const home = homeStore(bo, ing, branchId)
  const order = [
    ...stores.filter((s) => s.kind === 'kitchen'),
    home,
    ...stores.filter((s) => s.kind !== 'kitchen' && s.id !== home.id),
  ]
  return [...new Set(order.map((s) => s.id))]
}

export function costContext(bo: BackOfficeDb): CostContext {
  const ingredients = new Map(bo.ingredients.map((i) => [i.id, i]))
  const preps = new Map(bo.preps.map((p) => [p.id, p]))
  return { ingredient: (id) => ingredients.get(id), prep: (id) => preps.get(id) }
}

/* ─── On hand ───────────────────────────────────────────────────────────── */

export function onHand(bo: BackOfficeDb, ingredientId: string, storeIds?: string[]) {
  let total = 0
  for (const b of bo.batches) {
    if (b.ingredientId === ingredientId && (!storeIds || storeIds.includes(b.storeId)))
      total += b.qty
  }
  return roundQty(total)
}

/** ingredientId → storeId → qty */
export function stockMap(bo: BackOfficeDb) {
  const map = new Map<string, Record<string, number>>()
  for (const b of bo.batches) {
    let row = map.get(b.ingredientId)
    if (!row) map.set(b.ingredientId, (row = {}))
    row[b.storeId] = roundQty((row[b.storeId] ?? 0) + b.qty)
  }
  return map
}

/* ─── Movements ─────────────────────────────────────────────────────────── */

export interface MoveRef {
  kind: ReferenceKind
  id: string
  label: string
}

export interface MoveMeta {
  ref: MoveRef | null
  reason?: string | null
  userId?: string | null
  at: number
  /** false = change the batches but let the caller record (aggregated) movements */
  record?: boolean
}

export function addMovement(
  bo: BackOfficeDb,
  type: MovementType,
  ingredientId: string,
  storeId: string,
  qty: number,
  unitCost: number,
  meta: MoveMeta,
) {
  if (Math.abs(qty) < 1e-6) return
  const rec: MovementRec = [
    nextId(bo, 'm'),
    type,
    ingredientId,
    storeId,
    roundQty(qty),
    roundQty(unitCost, 6),
    meta.ref?.kind ?? null,
    meta.ref?.id ?? null,
    meta.ref?.label ?? null,
    meta.reason ?? null,
    meta.userId ?? null,
    meta.at,
  ]
  bo.movements.push(rec)
}

const expiryOf = (ing: Ingredient, at: number) =>
  ing.shelfLifeDays > 0 ? dubaiDate(at + ing.shelfLifeDays * DAY) : null

/**
 * Adds stock to a store as a new batch. Any shortfall booked earlier (a negative batch) is
 * settled first. Purchases update the weighted average cost.
 */
export function receiveStock(
  bo: BackOfficeDb,
  input: {
    ingredientId: string
    storeId: string
    qty: number
    unitCost: number
    expiryDate?: string | null
    source: string | null
    type: MovementType
    updateAverage: boolean
  },
  meta: MoveMeta,
) {
  const ing = ingredientOf(bo, input.ingredientId)
  if (!ing || input.qty <= 0) return
  if (input.updateAverage) {
    ing.avgCost = weightedAverageCost(onHand(bo, ing.id), ing.avgCost, input.qty, input.unitCost)
  }
  let left = input.qty
  for (const b of bo.batches) {
    if (left <= 0) break
    if (b.ingredientId !== ing.id || b.storeId !== input.storeId || b.qty >= 0) continue
    const settle = Math.min(left, -b.qty)
    b.qty = roundQty(b.qty + settle)
    left = roundQty(left - settle)
  }
  if (left > 0) {
    bo.batches.push({
      id: nextId(bo, 'b'),
      ingredientId: ing.id,
      storeId: input.storeId,
      qty: left,
      receivedQty: roundQty(input.qty),
      unitCost: roundQty(input.unitCost, 6),
      receivedAt: new Date(meta.at).toISOString(),
      expiryDate: input.expiryDate === undefined ? expiryOf(ing, meta.at) : input.expiryDate,
      source: input.source,
    })
  }
  pruneBatches(bo)
  if (meta.record !== false) {
    addMovement(
      bo,
      input.type,
      ing.id,
      input.storeId,
      input.qty,
      input.updateAverage ? input.unitCost : ing.avgCost,
      meta,
    )
  }
}

export interface Allocation {
  storeId: string
  qty: number
  batch: StockBatch | null
}

const batchOrder = (a: StockBatch, b: StockBatch) =>
  (a.expiryDate ?? '9999').localeCompare(b.expiryDate ?? '9999') ||
  a.receivedAt.localeCompare(b.receivedAt)

/**
 * Takes stock out FIFO by expiry, from the stores in `storeIds` (in that order). Whatever is
 * missing is booked against the first store as a negative batch, so on-hand can go below zero
 * the way it does in a real kitchen that sells before the paperwork is done.
 */
export function issueStock(
  bo: BackOfficeDb,
  input: { ingredientId: string; qty: number; storeIds: string[]; type: MovementType },
  meta: MoveMeta,
): Allocation[] {
  const ing = ingredientOf(bo, input.ingredientId)
  if (!ing || input.qty <= 0 || input.storeIds.length === 0) return []
  let left = roundQty(input.qty, 6)
  const allocations: Allocation[] = []
  for (const storeId of input.storeIds) {
    if (left <= 0) break
    const batches = bo.batches
      .filter((b) => b.ingredientId === ing.id && b.storeId === storeId && b.qty > 0)
      .sort(batchOrder)
    for (const b of batches) {
      if (left <= 0) break
      const take = Math.min(left, b.qty)
      b.qty = roundQty(b.qty - take, 6)
      left = roundQty(left - take, 6)
      allocations.push({ storeId, qty: take, batch: { ...b } })
    }
  }
  // Rounding dust (< 0.01 g / ml / piece) is not a shortfall
  if (left > 0.01) {
    const storeId = input.storeIds[0]!
    const deficit = bo.batches.find(
      (b) => b.ingredientId === ing.id && b.storeId === storeId && b.qty < 0,
    )
    if (deficit) deficit.qty = roundQty(deficit.qty - left, 6)
    else
      bo.batches.push({
        id: nextId(bo, 'b'),
        ingredientId: ing.id,
        storeId,
        qty: -left,
        receivedQty: 0,
        unitCost: ing.avgCost,
        receivedAt: new Date(meta.at).toISOString(),
        expiryDate: null,
        source: null,
      })
    allocations.push({ storeId, qty: left, batch: null })
  }
  pruneBatches(bo)
  if (meta.record !== false) {
    const byStore = new Map<string, number>()
    for (const a of allocations) byStore.set(a.storeId, (byStore.get(a.storeId) ?? 0) + a.qty)
    for (const [storeId, qty] of byStore)
      addMovement(bo, input.type, ing.id, storeId, -qty, ing.avgCost, meta)
  }
  return allocations
}

/** Moves stock between two stores, keeping each batch's expiry and cost. */
export function transferStock(
  bo: BackOfficeDb,
  input: { ingredientId: string; qty: number; fromStoreId: string; toStoreId: string },
  meta: MoveMeta,
) {
  const ing = ingredientOf(bo, input.ingredientId)
  if (!ing || input.qty <= 0) return
  const allocations = issueStock(
    bo,
    { ingredientId: ing.id, qty: input.qty, storeIds: [input.fromStoreId], type: 'transfer_out' },
    { ...meta, record: false },
  )
  for (const a of allocations) {
    receiveStock(
      bo,
      {
        ingredientId: ing.id,
        storeId: input.toStoreId,
        qty: a.qty,
        unitCost: a.batch?.unitCost ?? ing.avgCost,
        expiryDate: a.batch ? a.batch.expiryDate : expiryOf(ing, meta.at),
        source: a.batch?.source ?? null,
        type: 'transfer_in',
        updateAverage: false,
      },
      { ...meta, record: false },
    )
  }
  if (meta.record !== false) {
    addMovement(bo, 'transfer_out', ing.id, input.fromStoreId, -input.qty, ing.avgCost, meta)
    addMovement(bo, 'transfer_in', ing.id, input.toStoreId, input.qty, ing.avgCost, meta)
  }
}

/** Sets a store's quantity: `delta` > 0 adds a batch, < 0 issues FIFO from that store only. */
export function adjustStock(
  bo: BackOfficeDb,
  input: { ingredientId: string; storeId: string; delta: number; type: MovementType },
  meta: MoveMeta,
) {
  const ing = ingredientOf(bo, input.ingredientId)
  if (!ing || Math.abs(input.delta) < 1e-6) return
  if (input.delta > 0)
    receiveStock(
      bo,
      {
        ingredientId: ing.id,
        storeId: input.storeId,
        qty: input.delta,
        unitCost: ing.avgCost,
        source: null,
        type: input.type,
        updateAverage: false,
      },
      meta,
    )
  else
    issueStock(
      bo,
      { ingredientId: ing.id, qty: -input.delta, storeIds: [input.storeId], type: input.type },
      meta,
    )
}

/** Drops empty batches (keeps the store's shortfall batch while it is negative). */
function pruneBatches(bo: BackOfficeDb) {
  if (bo.batches.some((b) => Math.abs(b.qty) < 1e-6)) {
    bo.batches = bo.batches.filter((b) => Math.abs(b.qty) >= 1e-6)
  }
}

/* ─── Recipes → stock ───────────────────────────────────────────────────── */

export function recipeFor(bo: BackOfficeDb, itemId: string, sizeId: string | null) {
  return (
    bo.recipes.find((r) => r.itemId === itemId && r.sizeId === sizeId) ??
    bo.recipes.find((r) => r.itemId === itemId && r.sizeId === null) ??
    (sizeId === null ? bo.recipes.find((r) => r.itemId === itemId) : undefined)
  )
}

/** Library group behind an item's modifier group (`key` is the id carts and orders use). */
export function libraryGroup(bo: BackOfficeDb, itemId: string, groupKey: string) {
  const links = bo.itemAdmin[itemId]?.modifierLinks ?? []
  for (const link of links) {
    const group = bo.modifierGroups.find((g) => g.id === link.groupId)
    if (group?.key === groupKey) return group
  }
  return undefined
}

export function optionLines(
  bo: BackOfficeDb,
  itemId: string,
  groupKey: string,
  optionId: string,
): RecipeLine[] {
  return (
    libraryGroup(bo, itemId, groupKey)?.options.find((o) => o.id === optionId)?.ingredients ?? []
  )
}

/**
 * The modifier stock an average portion uses, for history and theoretical usage: required
 * groups take their first option 60 % of the time and share the rest; optional groups are
 * picked 12 % of the time (first two options).
 */
export function expectedModifierLines(bo: BackOfficeDb, item: MenuItem): RecipeLine[] {
  const out: RecipeLine[] = []
  for (const group of item.modifierGroups) {
    const lib = libraryGroup(bo, item.id, group.id)
    if (!lib) continue
    const options = lib.options.filter((o) => o.ingredients.length > 0)
    if (!options.length) continue
    const shares: number[] =
      group.min >= 1
        ? lib.options.map((_, i) =>
            lib.options.length === 1 ? 1 : i === 0 ? 0.6 : 0.4 / (lib.options.length - 1),
          )
        : lib.options.map((_, i) => (i < 2 ? 0.12 : 0))
    lib.options.forEach((option, i) => {
      const share = (shares[i] ?? 0) * Math.max(group.min, 1)
      if (share <= 0) return
      for (const line of option.ingredients) out.push({ ...line, qty: line.qty * share })
    })
  }
  return out
}

/** Raw ingredients for one portion of an item/size, with the average modifier mix. */
export function portionUsage(
  bo: BackOfficeDb,
  ctx: CostContext,
  item: MenuItem,
  sizeId: string | null,
): Map<string, number> {
  const recipe = recipeFor(bo, item.id, sizeId)
  const lines = [...(recipe?.lines ?? []), ...expectedModifierLines(bo, item)]
  try {
    return explodeRecipe(lines, ctx)
  } catch {
    return new Map()
  }
}

/** Stock lines one order item uses: its recipe plus the options actually chosen. */
export function orderItemLines(
  bo: BackOfficeDb,
  orderItem: {
    itemId: string
    sizeId: string | null
    modifiers: { groupId: string; optionId: string }[]
  },
): RecipeLine[] {
  const recipe = recipeFor(bo, orderItem.itemId, orderItem.sizeId)
  return [
    ...(recipe?.lines ?? []),
    ...orderItem.modifiers.flatMap((m) => optionLines(bo, orderItem.itemId, m.groupId, m.optionId)),
  ]
}

/** Order items that consume stock: sent to the kitchen and not voided, on orders not cancelled. */
export function consumesStock(
  order: { status: string },
  item: { sentAt: string | null; kitchenStatus: string },
) {
  return order.status !== 'cancelled' && item.sentAt !== null && item.kitchenStatus !== 'voided'
}
