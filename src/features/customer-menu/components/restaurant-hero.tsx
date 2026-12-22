import { Clock, MapPin, Star } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LogoMark } from '@/components/shared/logo'
import { FoodImage } from '@/components/storefront/food-image'
import { useLocale } from '@/hooks/use-locale'
import { restaurantStatus } from '../lib/restaurant-status'
import type { PublicRestaurant } from '../schemas/menu.schema'
import { OpenStatus } from './open-status'

interface RestaurantHeroProps {
  restaurant: PublicRestaurant
  now: Date
  /** Order-type switch or the dine-in table bar */
  children?: ReactNode
}

export function RestaurantHero({ restaurant, now, children }: RestaurantHeroProps) {
  const { t } = useTranslation()
  const { localized, number } = useLocale()
  const status = restaurantStatus(restaurant.openingHours, now)

  return (
    <section aria-labelledby="restaurant-name">
      <div className="relative mx-auto max-w-6xl sm:px-4 sm:pt-4">
        <FoodImage
          image={restaurant.cover}
          alt=""
          sizes="(min-width: 1152px) 1120px, 100vw"
          priority
          className="h-44 w-full sm:h-64 sm:rounded-3xl lg:h-72"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/0 to-black/10 sm:inset-x-4 sm:bottom-0 sm:top-4 sm:rounded-3xl"
        />
      </div>

      <div className="mx-auto max-w-6xl px-4">
        <div className="relative -mt-10 flex items-end gap-4 sm:-mt-12 sm:px-4">
          <div className="grid size-20 shrink-0 place-items-center rounded-2xl bg-card shadow-elevated ring-4 ring-background sm:size-24">
            <LogoMark className="h-9 sm:h-11" />
          </div>
        </div>

        <div className="mt-3 sm:px-4">
          <h1 id="restaurant-name" className="text-2xl font-bold tracking-tight sm:text-3xl">
            {localized(restaurant)}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('shop.hero.cuisine')}</p>

          <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <li className="inline-flex items-center gap-1.5">
              <Star className="size-4 fill-gold text-gold" aria-hidden />
              <span className="font-semibold">
                {number(restaurant.rating, { maximumFractionDigits: 1 })}
              </span>
              <span className="text-muted-foreground">
                {t('shop.hero.reviews', {
                  count: restaurant.reviewsCount,
                  formatted: number(restaurant.reviewsCount),
                })}
              </span>
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Clock className="size-4 text-muted-foreground" aria-hidden />
              <OpenStatus status={status} now={now} />
            </li>
            <li className="hidden items-center gap-1.5 text-muted-foreground sm:inline-flex">
              <MapPin className="size-4" aria-hidden />
              {restaurant.address}
            </li>
          </ul>

          {children && <div className="mt-4">{children}</div>}
        </div>
      </div>
    </section>
  )
}
