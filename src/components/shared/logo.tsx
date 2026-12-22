import { useTranslation } from 'react-i18next'
import logoFull from '@/assets/brand/logo-full.webp'
import logoMark from '@/assets/brand/logo-mark.webp'
import { cn } from '@/lib/utils'

/** The infinity symbol from the logo (decorative — pair it with a text name). Size it by height. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <img
      src={logoMark}
      alt=""
      aria-hidden
      width={320}
      height={187}
      draggable={false}
      className={cn('h-7 w-auto shrink-0 select-none object-contain', className)}
    />
  )
}

/** Full lockup (symbol + "APEXAORA RESTAURANT" wordmark). Best on dark surfaces. */
export function LogoLockup({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <img
      src={logoFull}
      alt={t('app.name')}
      width={720}
      height={544}
      draggable={false}
      className={cn('h-auto w-56 select-none object-contain', className)}
    />
  )
}

/** Symbol + app name, used in the sidebar, mobile header and auth screens. */
export function Logo({ className, collapsed }: { className?: string; collapsed?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <LogoMark className={collapsed ? 'h-6' : 'h-7'} />
      {collapsed ? (
        <span className="sr-only">{t('app.name')}</span>
      ) : (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[15px] font-semibold tracking-tight">{t('app.name')}</div>
          <div className="truncate text-[11px] font-medium text-gold-text">{t('app.tagline')}</div>
        </div>
      )}
    </div>
  )
}
