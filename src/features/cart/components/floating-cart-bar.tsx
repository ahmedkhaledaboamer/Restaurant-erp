import { Link } from '@tanstack/react-router'
import { AnimatePresence, m } from 'framer-motion'
import { ShoppingBag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@/hooks/use-locale'
import { useCartSummary } from '../hooks/use-cart-summary'

/** Phones: "3 items · AED 128.00 · View cart", floating above the menu. */
export function FloatingCartBar() {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const { totals, lines } = useCartSummary()
  const count = lines.reduce((sum, l) => sum + l.quantity, 0)

  return (
    <>
      {/* Keeps the last items reachable above the bar */}
      {count > 0 && <div aria-hidden className="h-24 lg:hidden" />}
      <AnimatePresence>
        {count > 0 && (
          <m.div
            initial={{ y: 96, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 96, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden"
          >
            <Link
              to="/cart"
              className="mx-auto flex h-14 max-w-xl items-center gap-3 rounded-2xl bg-primary px-4 text-primary-foreground shadow-elevated transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 active:scale-[0.99]"
            >
              <span className="relative grid size-9 place-items-center rounded-xl bg-white/15">
                <ShoppingBag className="size-5" aria-hidden />
                <m.span
                  key={count}
                  initial={{ scale: 0.5 }}
                  animate={{ scale: 1 }}
                  className="absolute -end-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-gold-foreground"
                >
                  {count}
                </m.span>
              </span>
              <span className="text-sm font-medium">
                {t('shop.common.items', { count })} ·{' '}
                <span className="tabular-nums">{currency(totals.total)}</span>
              </span>
              <span className="ms-auto text-sm font-semibold">{t('shop.cart.view')}</span>
            </Link>
          </m.div>
        )}
      </AnimatePresence>
    </>
  )
}
