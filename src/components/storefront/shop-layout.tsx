import { Link, Outlet } from '@tanstack/react-router'
import { AnimatePresence, domAnimation, LazyMotion, m, MotionConfig } from 'framer-motion'
import { Moon, ShoppingBag, Sun, User } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { setLanguage, setTheme } from '@/app/ui-slice'
import { LogoMark } from '@/components/shared/logo'
import { selectCartCount } from '@/features/cart/slice'
import { selectCustomer } from '@/features/customer-account/slice'
import { useMenu } from '@/features/customer-menu/api/use-menu'
import { useMenuHome } from '@/features/customer-menu/hooks/use-menu-home'
import { useLocale } from '@/hooks/use-locale'
import { useResolvedTheme } from '@/hooks/use-theme'
import { cn } from '@/lib/utils'

const iconButton =
  'relative grid size-11 shrink-0 place-items-center rounded-full text-foreground/80 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 [&_svg]:size-5'

/**
 * Public storefront shell: a light header (no admin chrome), the page, a small footer.
 * Framer Motion's lean `domAnimation` bundle is loaded once here for every storefront screen.
 */
export function ShopLayout() {
  const { t } = useTranslation()
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <div className="flex min-h-dvh flex-col bg-background">
          <a
            href="#shop-main"
            className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
          >
            {t('common.skipToContent')}
          </a>
          <ShopHeader />
          <main id="shop-main" tabIndex={-1} className="flex-1 outline-none">
            <Outlet />
          </main>
          <ShopFooter />
        </div>
      </MotionConfig>
    </LazyMotion>
  )
}

function ShopHeader() {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const dispatch = useAppDispatch()
  const home = useMenuHome()
  const count = useAppSelector(selectCartCount)
  const customer = useAppSelector(selectCustomer)
  const language = useAppSelector((s) => s.ui.language)
  const theme = useResolvedTheme()
  const { data } = useMenu()
  const name = data ? localized(data.restaurant) : t('app.name')
  const nextLanguage = language === 'ar' ? 'en' : 'ar'
  const initials = customer?.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-2 sm:px-4">
        <Link
          {...home}
          className="flex min-w-0 items-center gap-2 rounded-xl px-2 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <LogoMark className="h-6" />
          <span className="truncate text-[15px] font-semibold tracking-tight">{name}</span>
        </Link>

        <nav aria-label={t('shop.nav.label')} className="ms-auto flex items-center">
          <button
            type="button"
            className={iconButton}
            onClick={() => dispatch(setLanguage(nextLanguage))}
          >
            <span className="text-sm font-bold" lang={nextLanguage}>
              {nextLanguage === 'ar' ? 'ع' : 'EN'}
            </span>
            <span className="sr-only">{t('shop.nav.switchLanguage')}</span>
          </button>
          <button
            type="button"
            className={iconButton}
            onClick={() => dispatch(setTheme(theme === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? t('shop.nav.lightMode') : t('shop.nav.darkMode')}
          >
            {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
          </button>
          <Link
            to="/account"
            className={iconButton}
            aria-label={customer ? t('shop.nav.account') : t('shop.nav.signIn')}
            activeProps={{ className: 'text-primary' }}
          >
            {customer && initials ? (
              <span className="grid size-8 place-items-center rounded-full bg-brand-gradient text-xs font-semibold text-white">
                {initials}
              </span>
            ) : (
              <User aria-hidden />
            )}
          </Link>
          <Link
            to="/cart"
            className={iconButton}
            aria-label={t('shop.nav.cartCount', { count })}
            activeProps={{ className: 'text-primary' }}
          >
            <ShoppingBag aria-hidden />
            <AnimatePresence>
              {count > 0 && (
                <m.span
                  key={count}
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                  className="absolute end-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold tabular-nums text-primary-foreground ring-2 ring-background"
                  aria-hidden
                >
                  {count > 99 ? '99+' : count}
                </m.span>
              )}
            </AnimatePresence>
          </Link>
        </nav>
      </div>
    </header>
  )
}

function ShopFooter() {
  const { t } = useTranslation()
  const { localized, phone } = useLocale()
  const { data } = useMenu()
  const restaurant = data?.restaurant
  return (
    <footer className={cn('border-t border-border/60 bg-muted/30')}>
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <LogoMark className="h-7" />
          <div>
            <p className="font-medium text-foreground">
              {restaurant ? localized(restaurant) : t('app.name')}
            </p>
            {restaurant && <p>{restaurant.address}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {restaurant && (
            <a
              href={`tel:${restaurant.phone}`}
              className="inline-flex min-h-11 items-center hover:text-foreground"
              dir="ltr"
            >
              {phone(restaurant.phone)}
            </a>
          )}
          <span>{t('shop.footer.vatNote')}</span>
          <span>© {new Date().getFullYear()} Apex Aora</span>
        </div>
      </div>
    </footer>
  )
}
