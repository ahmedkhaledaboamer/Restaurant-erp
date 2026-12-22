import { describe, expect, it } from 'vitest'
import { classifyMenuEngineering } from './menu-engineering'

describe('classifyMenuEngineering', () => {
  const items = [
    { id: 'burger', qty: 400, unitMargin: 30 }, // popular, high margin → star
    { id: 'fries', qty: 350, unitMargin: 12 }, // popular, low margin → plowhorse
    { id: 'steak', qty: 40, unitMargin: 80 }, // unpopular, high margin → puzzle
    { id: 'soup', qty: 10, unitMargin: 8 }, // unpopular, low margin → dog
  ]

  it('uses 70 % of an equal share and the weighted average margin as thresholds', () => {
    const r = classifyMenuEngineering(items)
    expect(r.popularityThreshold).toBeCloseTo(17.5) // 100 / 4 × 0.7
    // (400×30 + 350×12 + 40×80 + 10×8) / 800 = 24.35
    expect(r.marginThreshold).toBeCloseTo(24.35)
  })

  it('places every item in its quadrant', () => {
    const r = classifyMenuEngineering(items)
    expect(Object.fromEntries(r.items.map((i) => [i.id, i.class]))).toEqual({
      burger: 'star',
      fries: 'plowhorse',
      steak: 'puzzle',
      soup: 'dog',
    })
    expect(r.items.reduce((s, i) => s + i.mixPct, 0)).toBeCloseTo(100)
  })

  it('treats nothing sold as low popularity and handles an empty menu', () => {
    const r = classifyMenuEngineering([{ id: 'x', qty: 0, unitMargin: 50 }])
    expect(r.items[0]!.class).toBe('puzzle')
    expect(classifyMenuEngineering([]).items).toEqual([])
  })
})
