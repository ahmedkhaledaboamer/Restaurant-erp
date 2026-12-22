/**
 * X / Z report numbers for a cashier shift. Pure (shared by the mock server and the tests).
 */
import { toAed, toFils } from '@/features/cart/lib/pricing'
import {
  POS_ORDER_TYPES,
  type Order,
  type PosOrderType,
} from '@/features/orders/schemas/order.schema'
import type { Shift, ShiftReport } from '../schemas/shift.schema'

const add = (a: number, b: number) => toAed(toFils(a) + toFils(b))

export function buildShiftReport(
  shift: Shift,
  orders: Order[],
  kind: 'X' | 'Z',
  now: Date = new Date(),
): ShiftReport {
  const inShift = (shiftId: string | null) => shiftId === shift.id
  const byMethod = { cash: 0, card: 0, online: 0 }
  const tips = { cash: 0, card: 0, online: 0, total: 0 }
  const byType = Object.fromEntries(
    POS_ORDER_TYPES.map((t) => [t, { count: 0, amount: 0 }]),
  ) as Record<PosOrderType, { count: number; amount: number }>

  let collected = 0
  let ordersCount = 0
  let guests = 0
  let grossSales = 0
  let discounts = 0
  let serviceCharge = 0
  let deliveryFees = 0
  let vat = 0
  let paidTotal = 0
  const voids = { count: 0, amount: 0 }
  const refunds = { count: 0, amount: 0, cash: 0 }
  let cancelled = 0

  for (const order of orders) {
    const payments = order.payments.filter((p) => inShift(p.shiftId))
    if (payments.length) {
      const typeRow = byType[order.type]
      typeRow.count += 1
      for (const p of payments) {
        byMethod[p.method] = add(byMethod[p.method], p.amount)
        tips[p.method] = add(tips[p.method], p.tip)
        tips.total = add(tips.total, p.tip)
        collected = add(collected, p.amount)
        typeRow.amount = add(typeRow.amount, p.amount)
      }
    }

    // Sales figures belong to the shift that took the final payment
    const last = order.payments.at(-1)
    if (order.status === 'paid' && last && inShift(last.shiftId)) {
      ordersCount += 1
      guests += order.guests
      grossSales = add(grossSales, order.totals.subtotal)
      discounts = add(discounts, order.totals.discount)
      serviceCharge = add(serviceCharge, order.totals.serviceCharge)
      deliveryFees = add(deliveryFees, order.totals.deliveryFee)
      vat = add(vat, order.totals.vat)
      paidTotal = add(paidTotal, order.totals.total)
    }

    if (inShift(order.shiftId)) {
      for (const item of order.items) {
        if (item.kitchenStatus !== 'voided') continue
        voids.count += item.quantity
        voids.amount = add(voids.amount, toAed(toFils(item.unitPrice) * item.quantity))
      }
      if (order.status === 'cancelled') cancelled += 1
    }

    for (const r of order.refunds) {
      if (!inShift(r.shiftId)) continue
      refunds.count += 1
      refunds.amount = add(refunds.amount, r.amount)
      if (r.method === 'cash') refunds.cash = add(refunds.cash, r.amount)
    }
  }

  const cashIn = shift.movements
    .filter((m) => m.type === 'in')
    .reduce((s, m) => add(s, m.amount), 0)
  const cashOut = shift.movements
    .filter((m) => m.type === 'out')
    .reduce((s, m) => add(s, m.amount), 0)
  const expected = toAed(
    toFils(shift.openingCash) +
      toFils(byMethod.cash) +
      toFils(tips.cash) -
      toFils(refunds.cash) +
      toFils(cashIn) -
      toFils(cashOut),
  )
  const counted = kind === 'Z' ? shift.countedCash : null

  return {
    kind,
    shift,
    generatedAt: now.toISOString(),
    ordersCount,
    guests,
    averageTicket: ordersCount ? toAed(Math.round(toFils(paidTotal) / ordersCount)) : 0,
    grossSales,
    discounts,
    serviceCharge,
    deliveryFees,
    vat,
    collected,
    byMethod,
    byType,
    tips,
    voids,
    refunds,
    cancelled: { count: cancelled },
    cash: {
      opening: shift.openingCash,
      sales: byMethod.cash,
      tips: tips.cash,
      refunds: refunds.cash,
      cashIn,
      cashOut,
      expected,
      counted,
      difference: counted == null ? null : toAed(toFils(counted) - toFils(expected)),
    },
  }
}
