import type { MeasureUnit, StockUnit } from '../schemas/inventory.schema'

type Dimension = 'mass' | 'volume' | 'count'

const UNIT_INFO: Record<MeasureUnit, { dimension: Dimension; factor: number }> = {
  g: { dimension: 'mass', factor: 1 },
  kg: { dimension: 'mass', factor: 1000 },
  ml: { dimension: 'volume', factor: 1 },
  l: { dimension: 'volume', factor: 1000 },
  piece: { dimension: 'count', factor: 1 },
}

export class UnitMismatchError extends Error {
  constructor(from: MeasureUnit, to: MeasureUnit) {
    super(`Cannot convert ${from} to ${to}`)
    this.name = 'UnitMismatchError'
  }
}

/** Rounds away float noise (0.1 + 0.2) without losing gram precision. */
export const roundQty = (value: number, digits = 4) => {
  const p = 10 ** digits
  return Math.round((value + Number.EPSILON) * p) / p
}

export const canConvert = (from: MeasureUnit, to: MeasureUnit) =>
  UNIT_INFO[from].dimension === UNIT_INFO[to].dimension

/** 1.5 kg → 1500 g. Throws when the units measure different things (g → ml). */
export function convertQty(qty: number, from: MeasureUnit, to: MeasureUnit): number {
  if (from === to) return qty
  if (!canConvert(from, to)) throw new UnitMismatchError(from, to)
  return roundQty((qty * UNIT_INFO[from].factor) / UNIT_INFO[to].factor)
}

/** Units a quantity of an ingredient stocked in `stockUnit` can be entered in. */
export function unitsFor(stockUnit: StockUnit): MeasureUnit[] {
  if (stockUnit === 'g') return ['g', 'kg']
  if (stockUnit === 'ml') return ['ml', 'l']
  return ['piece']
}

/** Purchase units → stock units (2 cartons × 12 × 330 ml). */
export const purchaseToStock = (qty: number, factor: number) => roundQty(qty * factor)
/** Stock units → purchase units. */
export const stockToPurchase = (qty: number, factor: number) => roundQty(qty / factor)

/** The friendliest unit to show a stock quantity in: 2 500 g → 2.5 kg, 300 ml → 300 ml. */
export function displayQty(qty: number, stockUnit: StockUnit): { qty: number; unit: MeasureUnit } {
  if (stockUnit === 'g' && Math.abs(qty) >= 1000)
    return { qty: roundQty(qty / 1000, 3), unit: 'kg' }
  if (stockUnit === 'ml' && Math.abs(qty) >= 1000)
    return { qty: roundQty(qty / 1000, 3), unit: 'l' }
  return { qty: roundQty(qty, stockUnit === 'piece' ? 2 : 1), unit: stockUnit }
}

/** AED per stock unit → AED per the unit people think in (per kg, per l, per piece). */
export function costPerDisplayUnit(costPerStockUnit: number, stockUnit: StockUnit) {
  return stockUnit === 'piece'
    ? { cost: costPerStockUnit, unit: 'piece' as const }
    : { cost: costPerStockUnit * 1000, unit: stockUnit === 'g' ? ('kg' as const) : ('l' as const) }
}
