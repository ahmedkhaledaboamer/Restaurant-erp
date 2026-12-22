import { describe, expect, it } from 'vitest'
import type { Order, Payment } from '@/features/orders/schemas/order.schema'
import type { Shift } from '../schemas/shift.schema'
import { buildShiftReport } from './shift-report'

const by = { id: 'usr_cashier', name: 'Cashier' }

const shift: Shift = {
  id: 'sh_1',
  number: 'S-1',
  branchId: 'br',
  cashier: by,
  status: 'closed',
  openedAt: '2026-01-01T06:00:00Z',
  closedAt: '2026-01-01T14:00:00Z',
  openingCash: 500,
  openingCount: { '100': 5 },
  closingCount: null,
  countedCash: 640,
  expectedCash: null,
  difference: null,
  closedBy: by,
  approvedBy: null,
  note: '',
  movements: [
    { id: 'm1', type: 'in', amount: 50, reason: 'change', at: '', by, approvedBy: null },
    { id: 'm2', type: 'out', amount: 30, reason: 'petty', at: '', by, approvedBy: null },
  ],
}

const pay = (method: Payment['method'], amount: number, tip = 0, shiftId = 'sh_1'): Payment => ({
  id: `p_${method}_${amount}`,
  method,
  amount,
  tip,
  tendered: amount,
  changeGiven: 0,
  cardLast4: null,
  reference: null,
  splitLabel: null,
  items: null,
  createdAt: '',
  by,
  shiftId,
  offline: false,
})

function order(partial: Partial<Order>): Order {
  return {
    type: 'dine_in',
    status: 'paid',
    guests: 2,
    shiftId: 'sh_1',
    items: [],
    payments: [],
    refunds: [],
    totals: {
      itemCount: 0,
      subtotal: 0,
      itemDiscounts: 0,
      orderDiscount: 0,
      discount: 0,
      serviceCharge: 0,
      serviceChargeRate: 0,
      deliveryFee: 0,
      vat: 0,
      vatRate: 5,
      vatIncluded: true,
      total: 0,
      paid: 0,
      tips: 0,
      refunded: 0,
      due: 0,
    },
    ...partial,
  } as Order
}

const withTotals = (o: Order, total: number, extra: Partial<Order['totals']> = {}) => ({
  ...o,
  totals: { ...o.totals, subtotal: total, total, ...extra },
})

const orders: Order[] = [
  withTotals(order({ payments: [pay('cash', 110, 5)] }), 110, { serviceCharge: 10, vat: 5.24 }),
  withTotals(order({ type: 'takeaway', payments: [pay('card', 40, 4), pay('cash', 20)] }), 60, {
    discount: 6,
  }),
  withTotals(order({ type: 'online', payments: [pay('online', 75)] }), 75, { deliveryFee: 7 }),
  // Paid in another shift: not counted
  withTotals(order({ payments: [pay('cash', 99, 0, 'sh_other')], shiftId: 'sh_other' }), 99),
  // Cancelled with a voided item, and a cash refund on the first order
  order({
    status: 'cancelled',
    items: [{ kitchenStatus: 'voided', quantity: 2, unitPrice: 12.5 } as Order['items'][number]],
  }),
  withTotals(
    order({
      payments: [pay('card', 30)],
      refunds: [
        {
          id: 'r1',
          amount: 12,
          method: 'cash',
          items: null,
          reason: 'quality',
          approvedBy: by,
          by,
          createdAt: '',
          shiftId: 'sh_1',
        },
      ],
    }),
    30,
  ),
]

describe('buildShiftReport', () => {
  const z = buildShiftReport(shift, orders, 'Z', new Date('2026-01-01T14:00:00Z'))

  it('sums sales by payment method and by order type', () => {
    expect(z.byMethod).toEqual({ cash: 130, card: 70, online: 75 })
    expect(z.collected).toBe(275)
    expect(z.byType.dine_in).toEqual({ count: 2, amount: 140 })
    expect(z.byType.takeaway).toEqual({ count: 1, amount: 60 })
    expect(z.byType.online).toEqual({ count: 1, amount: 75 })
  })

  it('counts orders, discounts, service, VAT, tips, voids and refunds', () => {
    expect(z.ordersCount).toBe(4)
    expect(z.grossSales).toBe(275)
    expect(z.discounts).toBe(6)
    expect(z.serviceCharge).toBe(10)
    expect(z.deliveryFees).toBe(7)
    expect(z.vat).toBe(5.24)
    expect(z.averageTicket).toBe(68.75)
    expect(z.tips).toEqual({ cash: 5, card: 4, online: 0, total: 9 })
    expect(z.voids).toEqual({ count: 2, amount: 25 })
    expect(z.refunds).toEqual({ count: 1, amount: 12, cash: 12 })
    expect(z.cancelled.count).toBe(1)
  })

  it('compares expected and counted cash', () => {
    // 500 opening + 130 cash sales + 5 cash tips − 12 cash refund + 50 in − 30 out
    expect(z.cash.expected).toBe(643)
    expect(z.cash.counted).toBe(640)
    expect(z.cash.difference).toBe(-3)
  })

  it('X report has no counted cash yet', () => {
    const x = buildShiftReport(shift, orders, 'X')
    expect(x.cash.counted).toBeNull()
    expect(x.cash.difference).toBeNull()
    expect(x.cash.expected).toBe(643)
  })
})
