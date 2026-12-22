import { roundQty } from './units'

/**
 * Weighted average cost after a receipt:
 *   (on hand × current average + received × received cost) ÷ (on hand + received)
 * Negative or empty stock takes the new cost as is (nothing left to average with).
 */
export function weightedAverageCost(
  onHand: number,
  avgCost: number,
  receivedQty: number,
  receivedUnitCost: number,
): number {
  if (receivedQty <= 0) return avgCost
  if (onHand <= 0) return receivedUnitCost
  return roundQty((onHand * avgCost + receivedQty * receivedUnitCost) / (onHand + receivedQty), 6)
}

export interface UsageInput {
  opening: number
  purchases: number
  transfersIn: number
  transfersOut: number
  returns: number
  closing: number
  /** Recorded waste */
  waste: number
  /** Sales × recipes */
  theoretical: number
}

export interface UsageResult {
  /** What actually left the shelves between the two counts */
  actual: number
  /** Theoretical usage plus recorded waste */
  expected: number
  /** Unexplained difference (+ = more used than expected) */
  variance: number
  variancePct: number | null
}

/** Actual usage = opening + purchases + transfers in − transfers out − returns − closing. */
export function usageVariance(input: UsageInput): UsageResult {
  const actual = roundQty(
    input.opening +
      input.purchases +
      input.transfersIn -
      input.transfersOut -
      input.returns -
      input.closing,
  )
  const expected = roundQty(input.theoretical + input.waste)
  const variance = roundQty(actual - expected)
  return {
    actual,
    expected,
    variance,
    variancePct: expected > 0 ? Math.round((variance / expected) * 1000) / 10 : null,
  }
}

/** Status shown in the stock table. */
export function stockStatus(onHand: number, minStock: number, expiringSoon: boolean) {
  if (onHand <= 0) return 'out' as const
  if (onHand <= minStock) return 'low' as const
  if (expiringSoon) return 'expiring' as const
  return 'ok' as const
}

/** Purchase units to order to get back above the reorder point (at least the reorder qty). */
export function suggestedOrderQty(
  onHand: number,
  onOrder: number,
  minStock: number,
  reorderQty: number,
  factor: number,
) {
  const shortfall = minStock - (onHand + onOrder)
  if (shortfall < 0) return 0
  const needed = Math.ceil((shortfall + factor * 0.0001) / factor)
  return Math.max(needed, Math.ceil(reorderQty))
}
