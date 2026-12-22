/**
 * Recipe costing: every line is converted to the ingredient's stock unit, grossed up for
 * wastage, and priced at the weighted average cost. Sub-recipes (prep items) are costed per
 * unit of their yield and can nest (a sauce made from another sauce).
 */
import type { MeasureUnit, StockUnit } from '@/features/inventory/schemas/inventory.schema'
import { convertQty, roundQty } from '@/features/inventory/lib/units'
import type { RecipeLine } from '../schemas/recipe.schema'

export interface CostIngredient {
  id: string
  baseUnit: StockUnit
  /** AED per stock unit */
  avgCost: number
}

export interface CostPrep {
  id: string
  yieldQty: number
  yieldUnit: StockUnit
  lines: RecipeLine[]
}

export interface CostContext {
  ingredient: (id: string) => CostIngredient | undefined
  prep: (id: string) => CostPrep | undefined
}

export class RecipeCycleError extends Error {
  constructor(prepId: string) {
    super(`Sub-recipe ${prepId} uses itself`)
    this.name = 'RecipeCycleError'
  }
}

/** Quantity to take from stock so `qty` is left after `wastagePct` % is trimmed away. */
export function grossQty(qty: number, wastagePct: number) {
  const keep = 1 - Math.min(Math.max(wastagePct, 0), 90) / 100
  return roundQty(qty / keep, 6)
}

const toUnit = (qty: number, from: MeasureUnit, to: StockUnit) => convertQty(qty, from, to)

/** AED per yield unit of a prep item (batch cost ÷ yield). */
export function prepUnitCost(prepId: string, ctx: CostContext, seen = new Set<string>()): number {
  if (seen.has(prepId)) throw new RecipeCycleError(prepId)
  const prep = ctx.prep(prepId)
  if (!prep || prep.yieldQty <= 0) return 0
  const next = new Set(seen).add(prepId)
  const batch = prep.lines.reduce((sum, line) => sum + lineCost(line, ctx, next).cost, 0)
  return batch / prep.yieldQty
}

export interface LineCost {
  lineId: string
  /** Gross quantity in the ingredient's / prep's stock unit */
  stockQty: number
  unitCost: number
  cost: number
  /** The ingredient or prep no longer exists, or its unit cannot be converted */
  missing: boolean
}

export function lineCost(line: RecipeLine, ctx: CostContext, seen = new Set<string>()): LineCost {
  const empty = { lineId: line.id, stockQty: 0, unitCost: 0, cost: 0, missing: true }
  const gross = grossQty(line.qty, line.wastagePct)
  try {
    if (line.kind === 'ingredient') {
      const ing = ctx.ingredient(line.refId)
      if (!ing) return empty
      const stockQty = toUnit(gross, line.unit, ing.baseUnit)
      return {
        lineId: line.id,
        stockQty,
        unitCost: ing.avgCost,
        cost: stockQty * ing.avgCost,
        missing: false,
      }
    }
    const prep = ctx.prep(line.refId)
    if (!prep) return empty
    const stockQty = toUnit(gross, line.unit, prep.yieldUnit)
    const unitCost = prepUnitCost(prep.id, ctx, seen)
    return { lineId: line.id, stockQty, unitCost, cost: stockQty * unitCost, missing: false }
  } catch (error) {
    if (error instanceof RecipeCycleError) throw error
    return empty
  }
}

export interface RecipeCost {
  total: number
  lines: LineCost[]
}

export function recipeCost(lines: RecipeLine[], ctx: CostContext): RecipeCost {
  const costs = lines.map((l) => lineCost(l, ctx))
  return { total: roundMoney(costs.reduce((s, c) => s + c.cost, 0)), lines: costs }
}

/**
 * Explodes a recipe into raw ingredients (stock units), recursing through sub-recipes.
 * Used for theoretical consumption and for deducting stock on sales and waste.
 */
export function explodeRecipe(
  lines: RecipeLine[],
  ctx: CostContext,
  multiplier = 1,
  out = new Map<string, number>(),
  seen = new Set<string>(),
): Map<string, number> {
  for (const line of lines) {
    const gross = grossQty(line.qty, line.wastagePct) * multiplier
    try {
      if (line.kind === 'ingredient') {
        const ing = ctx.ingredient(line.refId)
        if (!ing) continue
        const qty = toUnit(gross, line.unit, ing.baseUnit)
        out.set(ing.id, roundQty((out.get(ing.id) ?? 0) + qty, 6))
      } else {
        if (seen.has(line.refId)) throw new RecipeCycleError(line.refId)
        const prep = ctx.prep(line.refId)
        if (!prep || prep.yieldQty <= 0) continue
        const used = toUnit(gross, line.unit, prep.yieldUnit)
        explodeRecipe(prep.lines, ctx, used / prep.yieldQty, out, new Set(seen).add(prep.id))
      }
    } catch (error) {
      if (error instanceof RecipeCycleError) throw error
    }
  }
  return out
}

/** Would adding `candidateId` as a line of `prepId` create a loop? */
export function createsCycle(prepId: string, candidateId: string, ctx: CostContext): boolean {
  if (prepId === candidateId) return true
  const visit = (id: string, seen: Set<string>): boolean => {
    if (id === prepId) return true
    if (seen.has(id)) return false
    seen.add(id)
    return (ctx.prep(id)?.lines ?? []).some((l) => l.kind === 'prep' && visit(l.refId, seen))
  }
  return visit(candidateId, new Set())
}

export const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100

/** Menu prices include VAT in the UAE; food cost % is measured against the net price. */
export function netOfVat(price: number, vatPercent: number, vatInclusive: boolean) {
  return vatInclusive ? price / (1 + vatPercent / 100) : price
}

export interface CostMetrics {
  netPrice: number
  /** Food cost as % of the net price; null when the item is free */
  costPct: number | null
  /** Gross margin per portion, AED (net price − food cost) */
  margin: number
}

export function costMetrics(
  foodCost: number,
  price: number,
  vat: { percent: number; inclusive: boolean },
): CostMetrics {
  const netPrice = netOfVat(price, vat.percent, vat.inclusive)
  return {
    netPrice: roundMoney(netPrice),
    costPct: netPrice > 0 ? Math.round((foodCost / netPrice) * 1000) / 10 : null,
    margin: roundMoney(netPrice - foodCost),
  }
}

/** Selling price (incl. VAT when prices include it) that hits `targetPct` food cost, rounded up. */
export function suggestedPrice(
  foodCost: number,
  targetPct: number,
  vat: { percent: number; inclusive: boolean },
  step = 1,
) {
  if (foodCost <= 0 || targetPct <= 0) return 0
  const net = foodCost / (targetPct / 100)
  const gross = vat.inclusive ? net * (1 + vat.percent / 100) : net
  return Math.ceil(roundMoney(gross) / step) * step
}
