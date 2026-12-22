import { describe, expect, it } from 'vitest'
import { lineTotal, poTotals, priceChangePct } from './po-totals'

describe('purchase order totals', () => {
  it('adds 5 % VAT on the subtotal', () => {
    const t = poTotals([
      { qty: 2, unitPrice: 125 }, // 250.00
      { qty: 3.5, unitPrice: 18.4 }, // 64.40
      { qty: 12, unitPrice: 4.99 }, // 59.88
    ])
    expect(t.subtotal).toBe(374.28)
    expect(t.vat).toBe(18.71) // 18.714 → 18.71
    expect(t.total).toBe(392.99)
  })

  it('rounds each line to fils and supports other VAT rates', () => {
    expect(lineTotal({ qty: 3, unitPrice: 0.335 })).toBe(1.01)
    expect(poTotals([{ qty: 1, unitPrice: 100 }], 0)).toEqual({ subtotal: 100, vat: 0, total: 100 })
    expect(poTotals([])).toEqual({ subtotal: 0, vat: 0, total: 0 })
  })

  it('reports the price change against the previous price', () => {
    expect(priceChangePct(40, 46)).toBe(15)
    expect(priceChangePct(null, 46)).toBeNull()
    expect(priceChangePct(50, 45)).toBe(-10)
  })
})
