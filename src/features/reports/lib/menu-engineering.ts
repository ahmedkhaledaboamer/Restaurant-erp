/**
 * Menu engineering (Kasavana & Smith): every item is placed on two axes.
 * - Popularity: high when its share of portions sold is at least 70 % of an equal share
 *   (1 / number of items × 0.7).
 * - Profitability: high when its contribution margin per portion is at least the menu's
 *   average margin, weighted by portions sold.
 *
 * Stars (high/high) · Plowhorses (popular, low margin) · Puzzles (profitable, unpopular) ·
 * Dogs (low/low).
 */
export const MENU_CLASSES = ['star', 'plowhorse', 'puzzle', 'dog'] as const
export type MenuClass = (typeof MENU_CLASSES)[number]

export interface MenuEngineeringInput {
  /** Portions sold in the period */
  qty: number
  /** Net selling price minus food cost, per portion (AED, excl. VAT) */
  unitMargin: number
}

export interface MenuEngineeringResult<T> {
  items: (T & { class: MenuClass; mixPct: number; highPopularity: boolean; highMargin: boolean })[]
  /** Minimum menu-mix % for "high popularity" */
  popularityThreshold: number
  /** Weighted average contribution margin per portion */
  marginThreshold: number
}

export function classifyMenuEngineering<T extends MenuEngineeringInput>(
  items: T[],
  { popularityFactor = 0.7 }: { popularityFactor?: number } = {},
): MenuEngineeringResult<T> {
  const totalQty = items.reduce((s, i) => s + Math.max(0, i.qty), 0)
  const popularityThreshold = items.length ? (100 / items.length) * popularityFactor : 0
  const marginThreshold = totalQty
    ? items.reduce((s, i) => s + i.unitMargin * Math.max(0, i.qty), 0) / totalQty
    : 0

  return {
    popularityThreshold,
    marginThreshold,
    items: items.map((item) => {
      const mixPct = totalQty ? (Math.max(0, item.qty) / totalQty) * 100 : 0
      const highPopularity = totalQty > 0 && mixPct >= popularityThreshold
      const highMargin = item.unitMargin >= marginThreshold
      const cls: MenuClass = highPopularity
        ? highMargin
          ? 'star'
          : 'plowhorse'
        : highMargin
          ? 'puzzle'
          : 'dog'
      return { ...item, class: cls, mixPct, highPopularity, highMargin }
    }),
  }
}
