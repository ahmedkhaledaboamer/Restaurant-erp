import { describe, expect, it } from 'vitest'
import { stockStatus, suggestedOrderQty, usageVariance, weightedAverageCost } from './stock-math'

describe('weighted average cost', () => {
  it('blends the received cost with the stock on hand', () => {
    // 10 kg at 40/kg + 30 kg at 48/kg → 46/kg (per gram: 0.04 / 0.048 → 0.046)
    expect(weightedAverageCost(10_000, 0.04, 30_000, 0.048)).toBeCloseTo(0.046, 6)
  })

  it('takes the new cost when there is no stock and ignores empty receipts', () => {
    expect(weightedAverageCost(0, 0.04, 5000, 0.05)).toBe(0.05)
    expect(weightedAverageCost(-200, 0.04, 5000, 0.05)).toBe(0.05)
    expect(weightedAverageCost(1000, 0.04, 0, 0.09)).toBe(0.04)
  })
})

describe('theoretical vs actual usage', () => {
  it('computes actual usage and the unexplained variance', () => {
    const r = usageVariance({
      opening: 20_000,
      purchases: 50_000,
      transfersIn: 2_000,
      transfersOut: 4_000,
      returns: 1_000,
      closing: 18_000,
      waste: 1_500,
      theoretical: 46_000,
    })
    // 20 + 50 + 2 − 4 − 1 − 18 = 49 kg used; expected 46 + 1.5 = 47.5 kg
    expect(r.actual).toBe(49_000)
    expect(r.expected).toBe(47_500)
    expect(r.variance).toBe(1_500)
    expect(r.variancePct).toBe(3.2)
  })

  it('returns no % when nothing was expected', () => {
    const r = usageVariance({
      opening: 5,
      purchases: 0,
      transfersIn: 0,
      transfersOut: 0,
      returns: 0,
      closing: 5,
      waste: 0,
      theoretical: 0,
    })
    expect(r.variance).toBe(0)
    expect(r.variancePct).toBeNull()
  })
})

describe('stock status and reorder quantity', () => {
  it('flags out, low and expiring stock', () => {
    expect(stockStatus(0, 100, false)).toBe('out')
    expect(stockStatus(80, 100, true)).toBe('low')
    expect(stockStatus(500, 100, true)).toBe('expiring')
    expect(stockStatus(500, 100, false)).toBe('ok')
  })

  it('orders enough purchase units to clear the reorder point', () => {
    // short by 30 kg, sacks of 25 kg, reorder qty 1 → 2 sacks
    expect(suggestedOrderQty(10_000, 0, 40_000, 1, 25_000)).toBe(2)
    // reorder qty wins when larger
    expect(suggestedOrderQty(10_000, 0, 12_000, 4, 1_000)).toBe(4)
    // stock on order covers it
    expect(suggestedOrderQty(10_000, 35_000, 40_000, 1, 25_000)).toBe(0)
  })
})
