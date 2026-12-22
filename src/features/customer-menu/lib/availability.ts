import { isWithinWindow, nextWindowStart } from '@/lib/opening-hours'
import type { MenuCategory, MenuItem, TimeWindow } from '../schemas/menu.schema'

export type ItemAvailability =
  | { status: 'available' }
  | { status: 'soldOut' }
  /** Outside its serving window (e.g. breakfast): orderable again from `from` */
  | { status: 'later'; from: Date; window: TimeWindow }

/** The item's own window wins over its category's. */
export function itemWindow(item: MenuItem, category: MenuCategory | undefined) {
  return item.availability ?? category?.availability ?? null
}

export function itemAvailability(
  item: MenuItem,
  category: MenuCategory | undefined,
  now: Date,
): ItemAvailability {
  if (!item.isAvailable) return { status: 'soldOut' }
  const window = itemWindow(item, category)
  if (window && !isWithinWindow(window, now))
    return { status: 'later', from: nextWindowStart(window, now), window }
  return { status: 'available' }
}

/** Items that can go straight into the cart without opening the details sheet. */
export const isQuickAdd = (item: MenuItem) =>
  item.sizes.length === 0 && item.modifierGroups.every((g) => g.min === 0)
