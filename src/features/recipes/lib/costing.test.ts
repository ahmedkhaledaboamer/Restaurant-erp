import { describe, expect, it } from 'vitest'
import type { RecipeLine } from '../schemas/recipe.schema'
import {
  costMetrics,
  type CostContext,
  createsCycle,
  explodeRecipe,
  grossQty,
  prepUnitCost,
  RecipeCycleError,
  recipeCost,
  suggestedPrice,
} from './costing'

const line = (
  refId: string,
  qty: number,
  unit: RecipeLine['unit'],
  wastagePct = 0,
  kind: RecipeLine['kind'] = 'ingredient',
): RecipeLine => ({
  id: `${refId}-${qty}`,
  kind,
  refId,
  qty,
  unit,
  wastagePct,
  note: '',
})

// AED per stock unit
const ingredients = {
  beef: { id: 'beef', baseUnit: 'g' as const, avgCost: 0.06 }, // AED 60 / kg
  mayo: { id: 'mayo', baseUnit: 'g' as const, avgCost: 0.012 }, // AED 12 / kg
  ketchup: { id: 'ketchup', baseUnit: 'g' as const, avgCost: 0.008 },
  bun: { id: 'bun', baseUnit: 'piece' as const, avgCost: 1.5 },
  oil: { id: 'oil', baseUnit: 'ml' as const, avgCost: 0.009 },
}

const preps = {
  // 1 batch = 1 kg of burger sauce from 700 g mayo + 300 g ketchup
  sauce: {
    id: 'sauce',
    yieldQty: 1000,
    yieldUnit: 'g' as const,
    lines: [line('mayo', 700, 'g'), line('ketchup', 300, 'g')],
  },
  // a dressing that uses the sauce (nested sub-recipe), 500 ml batch
  dressing: {
    id: 'dressing',
    yieldQty: 500,
    yieldUnit: 'ml' as const,
    lines: [line('sauce', 250, 'g', 0, 'prep'), line('oil', 250, 'ml')],
  },
  loopA: {
    id: 'loopA',
    yieldQty: 100,
    yieldUnit: 'g' as const,
    lines: [line('loopB', 10, 'g', 0, 'prep')],
  },
  loopB: {
    id: 'loopB',
    yieldQty: 100,
    yieldUnit: 'g' as const,
    lines: [line('loopA', 10, 'g', 0, 'prep')],
  },
}

const ctx: CostContext = {
  ingredient: (id) => ingredients[id as keyof typeof ingredients],
  prep: (id) => preps[id as keyof typeof preps],
}

describe('recipe costing', () => {
  it('grosses up for wastage', () => {
    expect(grossQty(150, 25)).toBe(200)
    expect(grossQty(100, 0)).toBe(100)
  })

  it('costs ingredients with unit conversion and wastage', () => {
    // 0.15 kg beef with 25 % trim → 200 g × 0.06 = 12.00; 1 bun = 1.50
    const cost = recipeCost([line('beef', 0.15, 'kg', 25), line('bun', 1, 'piece')], ctx)
    expect(cost.total).toBe(13.5)
    expect(cost.lines[0]!.stockQty).toBe(200)
  })

  it('costs sub-recipes per unit of their yield, including nested ones', () => {
    // sauce batch = 700 × 0.012 + 300 × 0.008 = 8.4 + 2.4 = 10.80 per kg → 0.0108 / g
    expect(prepUnitCost('sauce', ctx)).toBeCloseTo(0.0108, 6)
    // dressing batch = 250 g sauce (2.70) + 250 ml oil (2.25) = 4.95 per 500 ml
    expect(prepUnitCost('dressing', ctx)).toBeCloseTo(0.0099, 6)
    const burger = recipeCost(
      [line('beef', 150, 'g'), line('bun', 1, 'piece'), line('sauce', 30, 'g', 0, 'prep')],
      ctx,
    )
    // 9.00 + 1.50 + 0.324 = 10.824 → 10.82
    expect(burger.total).toBe(10.82)
  })

  it('marks missing references instead of crashing and detects loops', () => {
    expect(recipeCost([line('ghost', 10, 'g')], ctx).lines[0]!.missing).toBe(true)
    // g cannot be measured in ml
    expect(recipeCost([line('beef', 10, 'ml')], ctx).lines[0]!.missing).toBe(true)
    expect(() => prepUnitCost('loopA', ctx)).toThrow(RecipeCycleError)
    expect(createsCycle('sauce', 'dressing', ctx)).toBe(true)
    expect(createsCycle('dressing', 'sauce', ctx)).toBe(false)
  })

  it('explodes recipes into raw ingredients', () => {
    const usage = explodeRecipe(
      [line('beef', 150, 'g', 25), line('sauce', 30, 'g', 0, 'prep')],
      ctx,
      2,
    )
    expect(usage.get('beef')).toBe(400)
    expect(usage.get('mayo')).toBeCloseTo(42, 6)
    expect(usage.get('ketchup')).toBeCloseTo(18, 6)
  })

  it('computes cost %, margin and a suggested price against the net price', () => {
    const vat = { percent: 5, inclusive: true }
    // AED 42 incl. VAT → 40 net; cost 12 → 30 %, margin 28
    expect(costMetrics(12, 42, vat)).toEqual({ netPrice: 40, costPct: 30, margin: 28 })
    // 30 % target for a cost of 13.50 → 45 net → 47.25 gross → rounded up to 48
    expect(suggestedPrice(13.5, 30, vat)).toBe(48)
    expect(suggestedPrice(13.5, 30, { percent: 5, inclusive: false })).toBe(45)
    expect(costMetrics(5, 0, vat).costPct).toBeNull()
  })
})
