import { useTranslation } from 'react-i18next'
import { FoodImage } from '@/components/storefront/food-image'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { ItemLink } from '../hooks/menu-mode'
import type { ItemAvailability } from '../lib/availability'
import { itemPrice } from '../lib/filter-menu'
import type { MenuItem, OrderType } from '../schemas/menu.schema'
import { AddControl } from './add-control'

/** Compact vertical card for horizontal rows (best sellers, order again). */
export function ItemTile({
  item,
  availability,
  orderType,
}: {
  item: MenuItem
  availability: ItemAvailability
  orderType: OrderType
}) {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const unavailable = availability.status !== 'available'
  return (
    <article className="relative w-40 shrink-0 snap-start sm:w-44">
      <div className="relative">
        <FoodImage
          image={item.images[0]}
          alt=""
          sizes="176px"
          className={cn('aspect-[4/3] w-full rounded-2xl', unavailable && 'opacity-60 grayscale')}
        />
        {unavailable ? (
          <span className="absolute inset-x-2 top-2 rounded-full bg-foreground/85 px-2 py-1 text-center text-[11px] font-semibold text-background">
            {availability.status === 'soldOut' ? t('shop.item.soldOut') : t('shop.item.later')}
          </span>
        ) : (
          <div className="absolute -bottom-3 end-2 z-10">
            <AddControl item={item} />
          </div>
        )}
      </div>
      <h3 className="mt-4 line-clamp-1 text-sm font-semibold">
        <ItemLink
          itemId={item.id}
          className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring/50"
        >
          {localized(item)}
        </ItemLink>
      </h3>
      <p className="text-sm tabular-nums text-muted-foreground">
        {item.sizes.length
          ? t('shop.item.fromPrice', { price: currency(itemPrice(item, orderType)) })
          : currency(itemPrice(item, orderType))}
      </p>
    </article>
  )
}
