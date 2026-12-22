import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { FoodImage } from '@/components/storefront/food-image'
import { useMenu } from '@/features/customer-menu/api/use-menu'
import { ItemDetailsSheet } from '@/features/customer-menu/components/item-details-sheet'
import { isQuickAdd, itemAvailability } from '@/features/customer-menu/lib/availability'
import { itemPrice } from '@/features/customer-menu/lib/filter-menu'
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import { useLocale } from '@/hooks/use-locale'
import { useNow } from '@/hooks/use-now'
import { lineAdded, selectActiveCart, selectOrderContext } from '../slice'

const UPSELL_CATEGORIES = ['drinks', 'desserts']

/** "Complete your meal": popular drinks and desserts not in the cart yet. */
export function UpsellRow() {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const dispatch = useAppDispatch()
  const { data } = useMenu()
  const cart = useAppSelector(selectActiveCart)
  const { orderType } = useAppSelector(selectOrderContext)
  const now = useNow(60_000)
  const [selected, setSelected] = useState<MenuItem | null>(null)
  const [open, setOpen] = useState(false)

  const items = useMemo(() => {
    if (!data) return []
    const inCart = new Set(cart.lines.map((l) => l.itemId))
    const categories = new Map(data.categories.map((c) => [c.id, c]))
    return data.items
      .filter(
        (i) =>
          UPSELL_CATEGORIES.includes(i.categoryId) &&
          !inCart.has(i.id) &&
          itemAvailability(i, categories.get(i.categoryId), now).status === 'available',
      )
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, 8)
  }, [data, cart.lines, now])

  if (!items.length) return null

  const add = (item: MenuItem) => {
    if (isQuickAdd(item))
      dispatch(lineAdded({ itemId: item.id, sizeId: null, modifiers: {}, quantity: 1, note: '' }))
    else {
      setSelected(item)
      setOpen(true)
    }
  }

  return (
    <section aria-labelledby="upsell-title">
      <h2 id="upsell-title" className="mb-3 font-semibold">
        {t('shop.cart.upsellTitle')}
      </h2>
      <div className="scrollbar-none -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        {items.map((item) => (
          <div key={item.id} className="w-36 shrink-0 snap-start">
            <div className="relative">
              <FoodImage
                image={item.images[0]}
                alt=""
                sizes="144px"
                className="aspect-[4/3] w-full rounded-xl"
              />
              <button
                type="button"
                onClick={() => add(item)}
                className="absolute -bottom-2 end-2 grid size-11 place-items-center rounded-full bg-background text-primary shadow-card ring-1 ring-primary/15 transition hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                aria-label={t('shop.item.addNamed', { name: localized(item) })}
              >
                <Plus className="size-5" />
              </button>
            </div>
            <p className="mt-3 line-clamp-1 text-sm font-medium">{localized(item)}</p>
            <p className="text-sm tabular-nums text-muted-foreground">
              {item.sizes.length
                ? t('shop.item.fromPrice', { price: currency(itemPrice(item, orderType)) })
                : currency(itemPrice(item, orderType))}
            </p>
          </div>
        ))}
      </div>
      <ItemDetailsSheet
        item={selected}
        open={open}
        onOpenChange={setOpen}
        onExitComplete={() => setSelected(null)}
      />
    </section>
  )
}
