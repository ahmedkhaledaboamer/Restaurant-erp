import { ChevronLeft, ChevronRight, Tag } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { FoodImage } from '@/components/storefront/food-image'
import { useValidatePromo } from '@/features/cart/api/use-promo'
import { promoApplied, selectOrderContext } from '@/features/cart/slice'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { useOpenItem } from '../hooks/menu-mode'
import type { Offer } from '../schemas/menu.schema'

/** Swipeable offers. An offer opens its item, or applies its promo code to the cart. */
export function OffersCarousel({ offers }: { offers: Offer[] }) {
  const { t } = useTranslation()
  const { pick, isRtl } = useLocale()
  const scroller = useRef<HTMLDivElement>(null)
  const openItem = useOpenItem()
  const dispatch = useAppDispatch()
  const { orderType } = useAppSelector(selectOrderContext)
  const validate = useValidatePromo()

  if (!offers.length) return null

  const scrollBy = (direction: 1 | -1) => {
    const el = scroller.current
    if (!el) return
    el.scrollBy({ left: direction * el.clientWidth * 0.8 * (isRtl ? -1 : 1), behavior: 'smooth' })
  }

  const activate = (offer: Offer) => {
    if (offer.itemId) return void openItem(offer.itemId)
    if (offer.promoCode)
      validate.mutate(
        { code: offer.promoCode, orderType },
        {
          onSuccess: (promo) => {
            dispatch(promoApplied(promo))
            toast.success(t('shop.offers.applied', { code: promo.code }))
          },
          onError: (error) => toast.error(getErrorMessage(error)),
        },
      )
  }

  return (
    <section aria-labelledby="offers-title" className="relative">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="offers-title" className="text-lg font-bold tracking-tight">
          {t('shop.offers.title')}
        </h2>
        <div className="hidden gap-1 sm:flex">
          <button
            type="button"
            onClick={() => scrollBy(-1)}
            className="grid size-11 place-items-center rounded-full border bg-card hover:bg-accent"
            aria-label={t('shop.offers.previous')}
          >
            <ChevronLeft className="size-4 rtl:rotate-180" />
          </button>
          <button
            type="button"
            onClick={() => scrollBy(1)}
            className="grid size-11 place-items-center rounded-full border bg-card hover:bg-accent"
            aria-label={t('shop.offers.next')}
          >
            <ChevronRight className="size-4 rtl:rotate-180" />
          </button>
        </div>
      </div>
      <div
        ref={scroller}
        className="scrollbar-none -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1"
      >
        {offers.map((offer) => (
          <button
            key={offer.id}
            type="button"
            onClick={() => activate(offer)}
            disabled={validate.isPending}
            className="group relative h-40 w-[82%] shrink-0 snap-start overflow-hidden rounded-2xl text-start shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 sm:w-[340px]"
          >
            <FoodImage
              image={offer.image}
              alt=""
              sizes="340px"
              className="absolute inset-0 size-full transition-transform duration-500 group-hover:scale-105"
            />
            <span
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent rtl:bg-gradient-to-t"
            />
            <span className="absolute inset-x-0 bottom-0 p-4 text-white">
              {offer.promoCode && (
                <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-0.5 text-xs font-bold text-gold-foreground">
                  <Tag className="size-3" aria-hidden />
                  {offer.promoCode}
                </span>
              )}
              <span className="block text-lg font-bold leading-tight">
                {pick(offer.titleEn, offer.titleAr)}
              </span>
              <span className="mt-0.5 block text-sm text-white/85">
                {pick(offer.subtitleEn, offer.subtitleAr)}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
