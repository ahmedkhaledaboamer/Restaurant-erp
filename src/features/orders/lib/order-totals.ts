/**
 * Order-level money: totals of an order (shared by the mock server, POS, receipts and reports)
 * and the split-bill helpers. Built on the one pricing utility in `features/cart/lib/pricing`.
 */
import {
  allocate,
  calculateOrderTotals,
  type PricingSettings,
  toAed,
  toFils,
} from '@/features/cart/lib/pricing'
import type { Order, OrderItem, OrderTotals } from '../schemas/order.schema'

type TotalsSource = Pick<
  Order,
  'items' | 'fulfilment' | 'discount' | 'promoDiscount' | 'deliveryFee' | 'payments' | 'refunds'
>

const sumFils = (values: number[]) => values.reduce((s, v) => s + toFils(v), 0)

/** Full totals of an order: voided items excluded, payments, tips and refunds included. */
export function computeOrderTotals(order: TotalsSource, settings: PricingSettings): OrderTotals {
  const core = calculateOrderTotals({
    lines: order.items
      .filter((i) => i.kitchenStatus !== 'voided')
      .map((i) => ({ unitPrice: i.unitPrice, quantity: i.quantity, discount: i.discount })),
    orderType: order.fulfilment,
    settings,
    orderDiscount: order.discount,
    promoDiscount: order.promoDiscount,
    deliveryFee: order.deliveryFee,
  })
  const paidFils = sumFils(order.payments.map((p) => p.amount))
  const tipsFils = sumFils(order.payments.map((p) => p.tip))
  const refundedFils = sumFils(order.refunds.map((r) => r.amount))
  return {
    ...core,
    paid: toAed(paidFils),
    tips: toAed(tipsFils),
    refunded: toAed(refundedFils),
    due: toAed(Math.max(0, toFils(core.total) - paidFils)),
  }
}

/** Net value of a line after its own discount — the weight used to share the bill. */
export function lineNet(
  item: Pick<OrderItem, 'unitPrice' | 'quantity' | 'discount'>,
  qty?: number,
) {
  const quantity = qty ?? item.quantity
  const gross = toFils(item.unitPrice) * quantity
  if (!item.discount) return toAed(gross)
  const whole = toFils(item.unitPrice) * item.quantity
  const off =
    item.discount.type === 'percent'
      ? Math.round((gross * Math.min(item.discount.value, 100)) / 100)
      : Math.round((Math.min(toFils(item.discount.value), whole) * quantity) / item.quantity)
  return toAed(Math.max(0, gross - off))
}

export interface ItemPick {
  itemId: string
  quantity: number
}

/** Units of each active item not yet settled by a split-by-items payment. */
export function unpaidQuantities(order: Pick<Order, 'items'>) {
  return order.items
    .filter((i) => i.kitchenStatus !== 'voided')
    .map((i) => ({ item: i, quantity: Math.max(0, i.quantity - i.paidQuantity) }))
    .filter((x) => x.quantity > 0)
}

/**
 * What the picked items cost, including their share of discounts, service charge, delivery
 * and VAT. Picking every unpaid unit always returns exactly the amount still due.
 */
export function itemsShare(order: Pick<Order, 'items' | 'totals'>, picks: ItemPick[]): number {
  const remaining = unpaidQuantities(order)
  const due = order.totals.due
  if (remaining.length === 0 || due <= 0) return 0
  const weights = remaining.map(({ item, quantity }) => toFils(lineNet(item, quantity)))
  const pickedWeight = remaining.reduce((sum, { item }, idx) => {
    const pick = picks.find((p) => p.itemId === item.id)
    if (!pick) return sum
    const q = Math.min(pick.quantity, remaining[idx]!.quantity)
    return sum + toFils(lineNet(item, q))
  }, 0)
  const total = weights.reduce((s, w) => s + w, 0)
  if (pickedWeight >= total) return due
  const [share] = allocate(due, [pickedWeight, total - pickedWeight])
  return share ?? 0
}

export interface SeatShare {
  seat: number | null
  items: ItemPick[]
  amount: number
}

/** The amount due split by seat; items without a seat are shared equally by every seat. */
export function seatShares(order: Pick<Order, 'items' | 'totals'>): SeatShare[] {
  const remaining = unpaidQuantities(order)
  const seats = [
    ...new Set(remaining.map((r) => r.item.seat).filter((s): s is number => s != null)),
  ].sort((a, b) => a - b)
  if (seats.length === 0) return []
  const shared = remaining.filter((r) => r.item.seat == null)
  const sharedFils = shared.reduce((s, r) => s + toFils(lineNet(r.item, r.quantity)), 0)
  const weights = seats.map(
    (seat) =>
      remaining
        .filter((r) => r.item.seat === seat)
        .reduce((s, r) => s + toFils(lineNet(r.item, r.quantity)), 0) +
      sharedFils / seats.length,
  )
  const amounts = allocate(order.totals.due, weights)
  return seats.map((seat, i) => ({
    seat,
    items: remaining
      .filter((r) => r.item.seat === seat)
      .map((r) => ({ itemId: r.item.id, quantity: r.quantity })),
    amount: amounts[i] ?? 0,
  }))
}

/** Label of the payment method an order was settled with ("split" when several tenders). */
export function settledMethod(order: Pick<Order, 'payments'>) {
  const methods = new Set(order.payments.map((p) => p.method))
  if (methods.size === 0) return null
  return methods.size > 1 || order.payments.length > 1 ? ('split' as const) : [...methods][0]!
}
