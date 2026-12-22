import { describe, expect, it } from 'vitest'
import {
  allocate,
  calculateOrderTotals,
  changeFor,
  type PricingSettings,
  quickCashOptions,
  splitEvenly,
} from '@/features/cart/lib/pricing'
import type { Order, OrderItem } from '../schemas/order.schema'
import { computeOrderTotals, itemsShare, seatShares, settledMethod } from './order-totals'

const INCLUSIVE: PricingSettings = {
  vatPercent: 5,
  serviceChargePercent: 10,
  pricesIncludeVat: true,
}
const EXCLUSIVE: PricingSettings = { ...INCLUSIVE, pricesIncludeVat: false }

let n = 0
function item(price: number, quantity = 1, extra: Partial<OrderItem> = {}): OrderItem {
  n += 1
  return {
    id: `i${n}`,
    itemId: `menu${n}`,
    code: String(100 + n),
    nameEn: `Item ${n}`,
    nameAr: `صنف ${n}`,
    sizeId: null,
    sizeNameEn: null,
    sizeNameAr: null,
    modifiers: [],
    quantity,
    unitPrice: price,
    note: '',
    allergy: false,
    seat: null,
    course: null,
    station: 'grill',
    prepMinutes: 10,
    kitchenStatus: 'new',
    round: 1,
    discount: null,
    paidQuantity: 0,
    sentAt: null,
    startedAt: null,
    readyAt: null,
    servedAt: null,
    voidReason: null,
    voidedBy: null,
    voidedAt: null,
    addedBy: null,
    ...extra,
  }
}

function order(items: OrderItem[], extra: Partial<Order> = {}): Order {
  const base = {
    items,
    fulfilment: 'dineIn' as const,
    discount: null,
    promoDiscount: 0,
    deliveryFee: 0,
    payments: [],
    refunds: [],
    ...extra,
  }
  return { ...(base as unknown as Order), totals: computeOrderTotals(base, INCLUSIVE) }
}

describe('calculateOrderTotals', () => {
  it('applies item discounts, then the order discount, then service and VAT (inclusive)', () => {
    const t = calculateOrderTotals({
      lines: [
        { unitPrice: 50, quantity: 2, discount: { type: 'percent', value: 10 } }, // 100 − 10
        { unitPrice: 20, quantity: 1, discount: { type: 'amount', value: 5 } }, // 20 − 5
      ],
      orderType: 'dineIn',
      settings: INCLUSIVE,
      orderDiscount: { type: 'amount', value: 5 },
    })
    expect(t.subtotal).toBe(120)
    expect(t.itemDiscounts).toBe(15)
    expect(t.orderDiscount).toBe(5)
    expect(t.discount).toBe(20)
    expect(t.serviceCharge).toBe(10) // 10 % of 100
    expect(t.total).toBe(110)
    expect(t.vat).toBe(5.24) // 110 × 5/105
  })

  it('adds VAT on top when prices exclude it, including on service and delivery', () => {
    const t = calculateOrderTotals({
      lines: [{ unitPrice: 40, quantity: 1 }],
      orderType: 'delivery',
      settings: EXCLUSIVE,
      deliveryFee: 10,
    })
    expect(t.serviceCharge).toBe(0)
    expect(t.deliveryFee).toBe(10)
    expect(t.vat).toBe(2.5)
    expect(t.total).toBe(52.5)
  })

  it('never discounts below zero and caps percent at 100', () => {
    const t = calculateOrderTotals({
      lines: [{ unitPrice: 10, quantity: 1, discount: { type: 'amount', value: 50 } }],
      orderType: 'pickup',
      settings: INCLUSIVE,
      orderDiscount: { type: 'percent', value: 150 },
      promoDiscount: 5,
    })
    expect(t.discount).toBe(10)
    expect(t.total).toBe(0)
  })
})

describe('computeOrderTotals', () => {
  it('excludes voided items and tracks payments, tips, refunds and what is due', () => {
    const o = order([item(30, 2), item(12, 1, { kitchenStatus: 'voided' })], {
      payments: [
        {
          id: 'p1',
          method: 'cash',
          amount: 20,
          tip: 2,
          tendered: 50,
          changeGiven: 28,
          cardLast4: null,
          reference: null,
          splitLabel: null,
          items: null,
          createdAt: '',
          by: { id: 'u', name: 'U' },
          shiftId: null,
          offline: false,
        },
      ],
    })
    expect(o.totals.subtotal).toBe(60)
    expect(o.totals.serviceCharge).toBe(6)
    expect(o.totals.total).toBe(66)
    expect(o.totals.paid).toBe(20)
    expect(o.totals.tips).toBe(2)
    expect(o.totals.due).toBe(46)
  })
})

describe('change and quick cash', () => {
  it('computes change to the fils and never negative', () => {
    expect(changeFor(37.45, 50)).toBe(12.55)
    expect(changeFor(0.1 + 0.2, 0.3)).toBe(0)
    expect(changeFor(80, 50)).toBe(0)
  })

  it('offers exact, round amounts and the next notes', () => {
    expect(quickCashOptions(37.45)).toEqual([37.45, 40, 50, 100, 200])
    expect(quickCashOptions(50)).toEqual([50, 100, 200, 500, 1000])
    expect(quickCashOptions(0)).toEqual([])
  })
})

describe('split bill', () => {
  it('splits equally and the parts add up exactly', () => {
    const parts = splitEvenly(100, 3)
    expect(parts).toEqual([33.34, 33.33, 33.33])
    expect(parts.reduce((s, p) => s + p * 100, 0)).toBe(10000)
  })

  it('allocates by weight with the largest remainder', () => {
    expect(allocate(10, [1, 1, 1])).toEqual([3.34, 3.33, 3.33])
    expect(allocate(10, [0, 0])).toEqual([5, 5])
    expect(allocate(99.99, [2, 1])).toEqual([66.66, 33.33])
  })

  it('charges picked items their share of service and VAT; all items = the amount due', () => {
    const burger = item(40, 1)
    const juice = item(20, 2)
    const o = order([burger, juice])
    expect(o.totals.total).toBe(88) // 80 + 10 % service
    expect(itemsShare(o, [{ itemId: burger.id, quantity: 1 }])).toBe(44)
    expect(itemsShare(o, [{ itemId: juice.id, quantity: 1 }])).toBe(22)
    expect(
      itemsShare(o, [
        { itemId: burger.id, quantity: 1 },
        { itemId: juice.id, quantity: 2 },
      ]),
    ).toBe(o.totals.due)
  })

  it('splits by seat and shares unseated items equally', () => {
    const o = order([item(30, 1, { seat: 1 }), item(50, 1, { seat: 2 }), item(20, 1)])
    const shares = seatShares(o)
    expect(shares.map((s) => s.seat)).toEqual([1, 2])
    expect(shares.map((s) => s.amount)).toEqual([44, 66]) // (30+10)·1.1, (50+10)·1.1
    expect(shares.reduce((s, x) => s + x.amount, 0)).toBe(o.totals.due)
  })

  it('labels an order paid with several tenders as split', () => {
    const pay = (method: 'cash' | 'card') => ({ method }) as Order['payments'][number]
    expect(settledMethod({ payments: [] })).toBeNull()
    expect(settledMethod({ payments: [pay('card')] })).toBe('card')
    expect(settledMethod({ payments: [pay('cash'), pay('card')] })).toBe('split')
  })
})
