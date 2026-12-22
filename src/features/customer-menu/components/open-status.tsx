import { useTranslation } from 'react-i18next'
import { useLocale } from '@/hooks/use-locale'
import { dubaiMidnight } from '@/lib/opening-hours'
import { cn } from '@/lib/utils'
import type { RestaurantStatus } from '../lib/restaurant-status'

/** "Open · Closes 1:00 AM" / "Closed · Opens tomorrow 8:00 AM" */
export function useOpenStatusText(status: RestaurantStatus, now: Date) {
  const { t } = useTranslation()
  const { clock, weekday } = useLocale()
  if (status.open)
    return status.closesAt ? t('shop.hours.closesAt', { time: clock(status.closesAt) }) : ''
  if (!status.opensAt) return t('shop.hours.closedForNow')
  const day = Math.round(
    (dubaiMidnight(status.opensAt).getTime() - dubaiMidnight(now).getTime()) / 86_400_000,
  )
  const time = clock(status.opensAt)
  if (day === 0) return t('shop.hours.opensAt', { time })
  if (day === 1) return t('shop.hours.opensTomorrow', { time })
  return t('shop.hours.opensOn', { day: weekday(status.opensAt), time })
}

export function OpenStatus({
  status,
  now,
  className,
}: {
  status: RestaurantStatus
  now: Date
  className?: string
}) {
  const { t } = useTranslation()
  const detail = useOpenStatusText(status, now)
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span
        className={cn(
          'inline-flex items-center gap-1.5 font-semibold',
          status.open ? 'text-success' : 'text-destructive',
        )}
      >
        <span className="relative flex size-2">
          {status.open && (
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
          )}
          <span className="relative inline-flex size-2 rounded-full bg-current" />
        </span>
        {status.open ? t('shop.hours.open') : t('shop.hours.closed')}
      </span>
      {detail && <span className="text-muted-foreground">· {detail}</span>}
    </span>
  )
}
