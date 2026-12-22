/**
 * Storefront pricing — the single source of truth for line prices and order totals.
 * Shared by the cart UI, checkout and the (mock) server, so the customer always sees
 * exactly what they will be charged. All arithmetic is done in integer fils (1/100 AED).
 *
 * UAE rules applied:
 *  - Discounts reduce the taxable amount.
 *  - Service charge (dine-in only) is calculated on the discounted subtotal and is subject to VAT.
 *  - Delivery fee (delivery only) is subject to VAT.
 *  - VAT is either included in menu prices (extracted for display) or added on top.
 */
import type {
  DeliveryZone,
  ItemSize,
  MenuItem,
  OrderType,
  Promo,
} from '@/features/customer-menu/schemas/menu.schema'

/** groupId → chosen option ids */
export type Selections = Record<string, string[]>

export const toFils = (aed: number) => Math.round(aed * 100)
export const toAed = (fils: number) => fils / 100

/* ─── Line pricing ──────────────────────────────────────────────────────── */

type PricedItem = Pick<MenuItem, 'price' | 'deliveryPrice' | 'sizes' | 'modifierGroups'>

export function findSize(item: Pick<MenuItem, 'sizes'>, sizeId: string | null) {
  return sizeId ? (item.sizes.find((s) => s.id === sizeId) ?? null) : null
}

/** Price of the item (or of the chosen size) for the order type, before modifiers. */
export function basePrice(item: PricedItem, sizeId: string | null, orderType: OrderType): number {
  const size: Pick<ItemSize, 'price' | 'deliveryPrice'> = findSize(item, sizeId) ?? item
  return orderType === 'delivery' ? size.deliveryPrice : size.price
}

/** Sum of the selected modifier option prices. Unknown ids are ignored. */
export function modifiersPrice(item: PricedItem, selections: Selections): number {
  let fils = 0
  for (const group of item.modifierGroups) {
    for (const optionId of selections[group.id] ?? []) {
      const option = group.options.find((o) => o.id === optionId)
      if (option) fils += toFils(option.price)
    }
  }
  return toAed(fils)
}

/** Unit price = base (size) price for the order type + modifiers. */
export function unitPrice(
  item: PricedItem,
  sizeId: string | null,
  selections: Selections,
  orderType: OrderType,
): number {
  return toAed(
    toFils(basePrice(item, sizeId, orderType)) + toFils(modifiersPrice(item, selections)),
  )
}

export function lineCalories(
  item: Pick<MenuItem, 'calories' | 'sizes' | 'modifierGroups'>,
  sizeId: string | null,
  selections: Selections,
): number {
  let kcal = findSize(item, sizeId)?.calories ?? item.calories
  for (const group of item.modifierGroups)
    for (const id of selections[group.id] ?? [])
      kcal += group.options.find((o) => o.id === id)?.calories ?? 0
  return kcal
}

/* ─── Selection rules ───────────────────────────────────────────────────── */

export type SelectionIssue =
  | { kind: 'size' }
  | { kind: 'min'; groupId: string; min: number }
  | { kind: 'max'; groupId: string; max: number }
  | { kind: 'unavailable'; groupId: string; optionId: string }

/** Every problem with a set of choices (empty array = valid and orderable). */
export function validateSelections(
  item: Pick<MenuItem, 'sizes' | 'modifierGroups'>,
  sizeId: string | null,
  selections: Selections,
): SelectionIssue[] {
  const issues: SelectionIssue[] = []
  if (item.sizes.length > 0 && !findSize(item, sizeId)) issues.push({ kind: 'size' })
  for (const group of item.modifierGroups) {
    const chosen = selections[group.id] ?? []
    if (chosen.length < group.min) issues.push({ kind: 'min', groupId: group.id, min: group.min })
    if (chosen.length > group.max) issues.push({ kind: 'max', groupId: group.id, max: group.max })
    for (const id of chosen) {
      const option = group.options.find((o) => o.id === id)
      if (!option || !option.isAvailable)
        issues.push({ kind: 'unavailable', groupId: group.id, optionId: id })
    }
  }
  return issues
}

/** Sorted, de-duplicated, empty groups removed — two equal choices produce equal keys. */
export function normalizeSelections(selections: Selections): Selections {
  const out: Selections = {}
  for (const groupId of Object.keys(selections).sort()) {
    const ids = [...new Set(selections[groupId])].sort()
    if (ids.length) out[groupId] = ids
  }
  return out
}

/** Identity of a cart line: same item + size + modifiers + note = same line. */
export function lineKey(line: {
  itemId: string
  sizeId: string | null
  modifiers: Selections
  note: string
}) {
  return JSON.stringify([
    line.itemId,
    line.sizeId,
    normalizeSelections(line.modifiers),
    line.note.trim().toLowerCase(),
  ])
}

/* ─── Promotions ────────────────────────────────────────────────────────── */

export type PromoStatus = 'none' | 'applied' | 'expired' | 'minNotMet' | 'notForOrderType'

export interface PromoEvaluation {
  status: PromoStatus
  /** Discount in AED (0 unless applied) */
  discount: number
  /** AED still needed to reach the promo's minimum order */
  shortfall: number
}

export function evaluatePromo(
  promo: Promo | null,
  subtotal: number,
  orderType: OrderType,
  now: Date = new Date(),
): PromoEvaluation {
  if (!promo) return { status: 'none', discount: 0, shortfall: 0 }
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() < now.getTime())
    return { status: 'expired', discount: 0, shortfall: 0 }
  if (promo.orderTypes && !promo.orderTypes.includes(orderType))
    return { status: 'notForOrderType', discount: 0, shortfall: 0 }

  const subtotalFils = toFils(subtotal)
  const minFils = toFils(promo.minOrder)
  if (subtotalFils < minFils)
    return { status: 'minNotMet', discount: 0, shortfall: toAed(minFils - subtotalFils) }

  let discountFils =
    promo.type === 'percent'
      ? Math.round((subtotalFils * promo.value) / 100)
      : Math.min(toFils(promo.value), subtotalFils)
  if (promo.maxDiscount != null) discountFils = Math.min(discountFils, toFils(promo.maxDiscount))
  return { status: 'applied', discount: toAed(discountFils), shortfall: 0 }
}

/* ─── Order totals ──────────────────────────────────────────────────────── */

export interface PricingSettings {
  vatPercent: number
  serviceChargePercent: number
  pricesIncludeVat: boolean
}

export interface TotalsInput {
  lines: { unitPrice: number; quantity: number }[]
  orderType: OrderType
  settings: PricingSettings
  promo?: Promo | null
  zone?: Pick<DeliveryZone, 'fee' | 'freeDeliveryOver'> | null
  now?: Date
}

export interface CartTotals {
  itemCount: number
  /** Sum of line totals (menu prices) */
  subtotal: number
  discount: number
  promoStatus: PromoStatus
  promoShortfall: number
  serviceCharge: number
  serviceChargeRate: number
  deliveryFee: number
  /** The zone charges a fee but this order qualifies for free delivery */
  deliveryFeeWaived: boolean
  vat: number
  vatRate: number
  /** VAT already included in the prices (shown for information, not added) */
  vatIncluded: boolean
  total: number
}

/** VAT on an amount (fils): extracted when prices include VAT, added on top otherwise. */
export function applyVat(grossFils: number, settings: PricingSettings) {
  const rate = settings.vatPercent
  const vatFils = settings.pricesIncludeVat
    ? Math.round((grossFils * rate) / (100 + rate))
    : Math.round((grossFils * rate) / 100)
  return { vatFils, totalFils: settings.pricesIncludeVat ? grossFils : grossFils + vatFils }
}

export function calculateTotals({
  lines,
  orderType,
  settings,
  promo = null,
  zone = null,
  now = new Date(),
}: TotalsInput): CartTotals {
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0)
  const subtotalFils = lines.reduce((sum, l) => sum + toFils(l.unitPrice) * l.quantity, 0)

  const promoResult = evaluatePromo(promo, toAed(subtotalFils), orderType, now)
  const discountFils = toFils(promoResult.discount)
  const netFils = subtotalFils - discountFils

  const serviceRate = orderType === 'dineIn' ? settings.serviceChargePercent : 0
  const serviceFils = Math.round((netFils * serviceRate) / 100)

  let deliveryFils = 0
  let deliveryFeeWaived = false
  if (orderType === 'delivery' && zone && itemCount > 0) {
    const free = zone.freeDeliveryOver != null && netFils >= toFils(zone.freeDeliveryOver)
    deliveryFeeWaived = free && zone.fee > 0
    deliveryFils = free ? 0 : toFils(zone.fee)
  }

  const grossFils = netFils + serviceFils + deliveryFils
  const rate = settings.vatPercent
  const { vatFils, totalFils } = applyVat(grossFils, settings)

  return {
    itemCount,
    subtotal: toAed(subtotalFils),
    discount: toAed(discountFils),
    promoStatus: promoResult.status,
    promoShortfall: promoResult.shortfall,
    serviceCharge: toAed(serviceFils),
    serviceChargeRate: serviceRate,
    deliveryFee: toAed(deliveryFils),
    deliveryFeeWaived,
    vat: toAed(vatFils),
    vatRate: rate,
    vatIncluded: settings.pricesIncludeVat,
    total: toAed(totalFils),
  }
}

/* ─── Operations (POS) totals ───────────────────────────────────────────── */

export interface LineDiscount {
  type: 'percent' | 'amount'
  /** Percent (10 = 10 %) or AED off the whole line */
  value: number
}

/** Discount (fils) on an amount (fils); never more than the amount. */
export function discountFils(amountFils: number, discount: LineDiscount | null | undefined) {
  if (!discount || discount.value <= 0 || amountFils <= 0) return 0
  const raw =
    discount.type === 'percent'
      ? Math.round((amountFils * Math.min(discount.value, 100)) / 100)
      : toFils(discount.value)
  return Math.min(raw, amountFils)
}

export interface OrderLineInput {
  unitPrice: number
  quantity: number
  discount?: LineDiscount | null
}

export interface OrderTotalsInput {
  lines: OrderLineInput[]
  /** Pricing type: dine-in gets the service charge, delivery may carry a fee */
  orderType: OrderType
  settings: PricingSettings
  /** Manual order discount (after item discounts) */
  orderDiscount?: LineDiscount | null
  /** Promo-code discount in AED, fixed when the order was placed */
  promoDiscount?: number
  deliveryFee?: number
}

export interface OrderTotalsCore {
  itemCount: number
  subtotal: number
  itemDiscounts: number
  orderDiscount: number
  discount: number
  serviceCharge: number
  serviceChargeRate: number
  deliveryFee: number
  vat: number
  vatRate: number
  vatIncluded: boolean
  total: number
}

/**
 * POS order totals: subtotal → item discounts → order discount (manual + promo) →
 * service charge (dine-in) → delivery fee → VAT. Same UAE rules as `calculateTotals`.
 */
export function calculateOrderTotals({
  lines,
  orderType,
  settings,
  orderDiscount = null,
  promoDiscount = 0,
  deliveryFee = 0,
}: OrderTotalsInput): OrderTotalsCore {
  let itemCount = 0
  let subtotalFils = 0
  let itemDiscountFils = 0
  for (const line of lines) {
    const gross = toFils(line.unitPrice) * line.quantity
    itemCount += line.quantity
    subtotalFils += gross
    itemDiscountFils += discountFils(gross, line.discount)
  }
  const afterItems = subtotalFils - itemDiscountFils
  const manualFils = discountFils(afterItems, orderDiscount)
  const promoFils = Math.min(toFils(promoDiscount), afterItems - manualFils)
  const orderDiscountFils = manualFils + promoFils
  const netFils = afterItems - orderDiscountFils

  const serviceRate = orderType === 'dineIn' ? settings.serviceChargePercent : 0
  const serviceFils = Math.round((netFils * serviceRate) / 100)
  const deliveryFils = orderType === 'delivery' && itemCount > 0 ? toFils(deliveryFee) : 0
  const { vatFils, totalFils } = applyVat(netFils + serviceFils + deliveryFils, settings)

  return {
    itemCount,
    subtotal: toAed(subtotalFils),
    itemDiscounts: toAed(itemDiscountFils),
    orderDiscount: toAed(orderDiscountFils),
    discount: toAed(itemDiscountFils + orderDiscountFils),
    serviceCharge: toAed(serviceFils),
    serviceChargeRate: serviceRate,
    deliveryFee: toAed(deliveryFils),
    vat: toAed(vatFils),
    vatRate: settings.vatPercent,
    vatIncluded: settings.pricesIncludeVat,
    total: toAed(totalFils),
  }
}

/* ─── Payments: change, quick cash, splitting ───────────────────────────── */

/** Change to hand back (AED); 0 when the cash does not cover the amount due. */
export function changeFor(due: number, tendered: number) {
  return toAed(Math.max(0, toFils(tendered) - toFils(due)))
}

const NOTES = [5, 10, 20, 50, 100, 200, 500, 1000]

/** "Exact" plus the next round amounts and notes a guest is likely to hand over. */
export function quickCashOptions(due: number, max = 5): number[] {
  const dueFils = toFils(due)
  if (dueFils <= 0) return []
  const options = new Set<number>([dueFils])
  for (const step of [500, 1000, 5000]) options.add(Math.ceil(dueFils / step) * step)
  for (const note of NOTES) if (note * 100 > dueFils) options.add(note * 100)
  return [...options]
    .filter((f) => f >= dueFils)
    .sort((a, b) => a - b)
    .slice(0, max)
    .map(toAed)
}

/**
 * Splits an amount (AED) by weights with the largest-remainder method: the parts always add
 * up to the amount exactly, to the fils.
 */
export function allocate(amount: number, weights: number[]): number[] {
  const totalFils = toFils(amount)
  const sum = weights.reduce((s, w) => s + Math.max(0, w), 0)
  if (weights.length === 0) return []
  if (sum <= 0)
    return allocate(
      amount,
      weights.map(() => 1),
    )
  const exact = weights.map((w) => (totalFils * Math.max(0, w)) / sum)
  const parts = exact.map(Math.floor)
  let rest = totalFils - parts.reduce((s, p) => s + p, 0)
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) parts[order[k]!.i]! += 1
  return parts.map(toAed)
}

/** Equal split between N guests (first guests pay the odd fils). */
export const splitEvenly = (amount: number, people: number) =>
  allocate(
    amount,
    Array.from({ length: Math.max(1, Math.floor(people)) }, () => 1),
  )
