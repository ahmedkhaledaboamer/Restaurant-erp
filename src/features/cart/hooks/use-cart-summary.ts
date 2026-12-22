import { useMemo } from 'react'
import { useAppSelector } from '@/app/hooks'
import { useDeliveryZones, useMenu } from '@/features/customer-menu/api/use-menu'
import { itemAvailability } from '@/features/customer-menu/lib/availability'
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import { useNow } from '@/hooks/use-now'
import {
  calculateTotals,
  type CartTotals,
  findSize,
  unitPrice,
  validateSelections,
} from '../lib/pricing'
import { type Cart, type CartLine, selectActiveCart, selectOrderContext } from '../slice'

export type LineIssue = 'missing' | 'soldOut' | 'later' | 'invalidChoices'

export interface PricedLine extends CartLine {
  item: MenuItem | null
  unitPrice: number
  total: number
  /** Lines with an issue are shown but left out of the totals and the order */
  issue: LineIssue | null
}

export interface CartSummary {
  cart: Cart
  lines: PricedLine[]
  /** Lines that can be ordered right now */
  orderable: PricedLine[]
  totals: CartTotals
  isLoading: boolean
}

/** Joins the cart with the live menu, re-prices it for the current order type and totals it. */
export function useCartSummary(): CartSummary {
  const cart = useAppSelector(selectActiveCart)
  const context = useAppSelector(selectOrderContext)
  const menu = useMenu()
  const zones = useDeliveryZones()
  const now = useNow(60_000)

  return useMemo(() => {
    const items = new Map(menu.data?.items.map((i) => [i.id, i]))
    const categories = new Map(menu.data?.categories.map((c) => [c.id, c]))

    const lines: PricedLine[] = cart.lines.map((line) => {
      const item = items.get(line.itemId) ?? null
      if (!item)
        return { ...line, item, unitPrice: 0, total: 0, issue: menu.data ? 'missing' : null }
      const availability = itemAvailability(item, categories.get(item.categoryId), now)
      const invalid = validateSelections(item, line.sizeId, line.modifiers).length > 0
      const price = invalid ? 0 : unitPrice(item, line.sizeId, line.modifiers, context.orderType)
      const issue: LineIssue | null =
        availability.status === 'soldOut'
          ? 'soldOut'
          : availability.status === 'later'
            ? 'later'
            : invalid
              ? 'invalidChoices'
              : null
      return {
        ...line,
        item,
        unitPrice: price,
        total: Math.round(price * 100 * line.quantity) / 100,
        issue,
      }
    })
    const orderable = lines.filter((l) => l.item && !l.issue)
    const restaurant = menu.data?.restaurant
    const zone =
      context.orderType === 'delivery'
        ? (zones.data?.find((z) => z.id === context.zoneId) ?? null)
        : null

    const totals = calculateTotals({
      lines: orderable,
      orderType: context.orderType,
      settings: restaurant ?? { vatPercent: 5, serviceChargePercent: 0, pricesIncludeVat: true },
      promo: cart.promo,
      zone,
      now,
    })
    return { cart, lines, orderable, totals, isLoading: menu.isPending }
  }, [cart, context.orderType, context.zoneId, menu.data, menu.isPending, zones.data, now])
}

/** "Large · Oat milk, Extra shot" */
export function describeLine(
  item: MenuItem,
  line: Pick<CartLine, 'sizeId' | 'modifiers'>,
  pick: (en: string, ar: string) => string,
) {
  const size = findSize(item, line.sizeId)
  const options = item.modifierGroups.flatMap((g) =>
    (line.modifiers[g.id] ?? []).flatMap((id) => {
      const o = g.options.find((x) => x.id === id)
      return o ? [pick(o.nameEn, o.nameAr)] : []
    }),
  )
  return [size ? pick(size.nameEn, size.nameAr) : null, options.join(pick(', ', '، '))]
    .filter(Boolean)
    .join(' · ')
}
