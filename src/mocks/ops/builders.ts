/**
 * Pure order builders shared by the seed and the mock handlers. They re-price every item from
 * the menu (client prices are never trusted) and compute totals with the shared utility.
 */
import { validateSelections } from '@/features/cart/lib/pricing'
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import { type ItemRequest, makeItem } from '@/features/orders/lib/build-item'
import type { Actor, Fulfilment, OrderItem } from '@/features/orders/schemas/order.schema'
import { isWithinWindow } from '@/lib/opening-hours'

export {
  blankOrder,
  deriveStatus,
  finalizeOrder,
  itemId,
  makeItem,
  type ItemRequest,
} from '@/features/orders/lib/build-item'

export interface ItemProblem {
  itemId: string
  reason: 'notFound' | 'soldOut' | 'outsideHours' | 'invalidChoices'
}

/** Builds order items, collecting every problem instead of failing on the first. */
export function buildItems(
  menu: MenuItem[],
  requests: ItemRequest[],
  fulfilment: Fulfilment,
  now: Date,
  opts: {
    round: number
    sentAt: string | null
    actor: Actor | null
    checkAvailability?: boolean
  },
): { items: OrderItem[]; problems: ItemProblem[] } {
  const items: OrderItem[] = []
  const problems: ItemProblem[] = []
  for (const req of requests) {
    const menuItem = menu.find((m) => m.id === req.itemId)
    if (!menuItem) {
      problems.push({ itemId: req.itemId, reason: 'notFound' })
      continue
    }
    if (opts.checkAvailability !== false) {
      if (!menuItem.isAvailable) {
        problems.push({ itemId: menuItem.id, reason: 'soldOut' })
        continue
      }
      if (menuItem.availability && !isWithinWindow(menuItem.availability, now)) {
        problems.push({ itemId: menuItem.id, reason: 'outsideHours' })
        continue
      }
    }
    if (validateSelections(menuItem, req.sizeId, req.modifiers ?? {}).length) {
      problems.push({ itemId: menuItem.id, reason: 'invalidChoices' })
      continue
    }
    items.push(makeItem(menuItem, req, fulfilment, opts))
  }
  return { items, problems }
}
