import { Clock } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { FoodImage } from '@/components/storefront/food-image'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { ItemLink } from '../hooks/menu-mode'
import type { ItemAvailability } from '../lib/availability'
import { itemCalories, itemPrice } from '../lib/filter-menu'
import type { DietaryTag, MenuItem, OrderType } from '../schemas/menu.schema'
import { AddControl } from './add-control'
import { TAG_TONE, TagIcon } from './tag-icon'

/** Tags shown on cards, most useful first (the rest are in the details sheet). */
const CARD_TAGS: DietaryTag[] = [
  'bestSeller',
  'chefsPick',
  'new',
  'spicy',
  'vegan',
  'vegetarian',
  'glutenFree',
]

export function ItemTags({
  tags,
  max = 3,
  className,
}: {
  tags: DietaryTag[]
  max?: number
  className?: string
}) {
  const { t } = useTranslation()
  const shown = CARD_TAGS.filter((tag) => tags.includes(tag))
    // Vegan implies vegetarian: don't show both
    .filter((tag) => !(tag === 'vegetarian' && tags.includes('vegan')))
    .slice(0, max)
  if (!shown.length) return null
  return (
    <ul className={cn('flex flex-wrap gap-x-3 gap-y-1', className)}>
      {shown.map((tag) => (
        <li
          key={tag}
          className={cn('inline-flex items-center gap-1 text-xs font-medium', TAG_TONE[tag])}
        >
          <TagIcon tag={tag} className="size-3.5" />
          {t(`shop.tags.${tag}`)}
        </li>
      ))}
    </ul>
  )
}

export function AvailabilityNote({ availability }: { availability: ItemAvailability }) {
  const { t } = useTranslation()
  const { clock } = useLocale()
  if (availability.status === 'later')
    return (
      <p className="inline-flex items-center gap-1 text-xs font-medium text-warning">
        <Clock className="size-3.5" aria-hidden />
        {t('shop.item.availableFrom', { time: clock(availability.from) })}
      </p>
    )
  return null
}

interface MenuItemCardProps {
  item: MenuItem
  availability: ItemAvailability
  orderType: OrderType
  /** First cards load their photo eagerly */
  priority?: boolean
}

/** Row card: text on the start side, photo with the Add control on the end side. */
export const MenuItemCard = memo(function MenuItemCard({
  item,
  availability,
  orderType,
  priority,
}: MenuItemCardProps) {
  const { t } = useTranslation()
  const { localized, pick, currency, number } = useLocale()
  const name = localized(item)
  const unavailable = availability.status !== 'available'
  const fromPrice = item.sizes.length > 0

  return (
    <article
      className={cn(
        'group relative flex gap-3 rounded-2xl border border-border/70 bg-card p-3 shadow-soft transition-shadow hover:shadow-card',
        unavailable && 'bg-muted/40',
      )}
    >
      <div className={cn('flex min-w-0 flex-1 flex-col', unavailable && 'grayscale-[35%]')}>
        <h3 className="line-clamp-2 font-semibold leading-snug">
          {/* Stretched link: the whole card opens the details */}
          <ItemLink
            itemId={item.id}
            className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring/50"
          >
            {name}
          </ItemLink>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
          {pick(item.descriptionEn, item.descriptionAr)}
        </p>
        <ItemTags tags={item.tags} className="mt-2" />
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-2">
          <span className="font-semibold tabular-nums">
            {fromPrice
              ? t('shop.item.fromPrice', { price: currency(itemPrice(item, orderType)) })
              : currency(itemPrice(item, orderType))}
          </span>
          <span className="text-xs text-muted-foreground">
            {t('shop.item.kcal', { value: number(itemCalories(item)) })}
          </span>
        </div>
        <AvailabilityNote availability={availability} />
      </div>

      <div className="relative w-[120px] shrink-0 self-start sm:w-[132px]">
        <FoodImage
          image={item.images[0]}
          alt=""
          sizes="132px"
          priority={priority}
          className={cn('aspect-square w-full rounded-xl', unavailable && 'opacity-60 grayscale')}
        />
        {availability.status === 'soldOut' && (
          <span className="absolute inset-x-2 top-2 rounded-full bg-foreground/85 px-2 py-1 text-center text-[11px] font-semibold uppercase tracking-wide text-background">
            {t('shop.item.soldOut')}
          </span>
        )}
        {!unavailable && (
          <div className="relative z-10 -mt-6 flex justify-center">
            <AddControl item={item} />
          </div>
        )}
      </div>
    </article>
  )
})
