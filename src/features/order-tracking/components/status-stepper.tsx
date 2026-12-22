import { m } from 'framer-motion'
import {
  Bike,
  Check,
  ChefHat,
  ClipboardCheck,
  Home,
  type LucideIcon,
  PackageCheck,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { type CustomerOrder, type OrderStatus, STATUS_FLOW } from '../schemas/order.schema'

export const STATUS_ICONS: Record<OrderStatus, LucideIcon> = {
  received: ClipboardCheck,
  preparing: ChefHat,
  ready: PackageCheck,
  outForDelivery: Bike,
  delivered: Home,
  pickedUp: ShoppingBag,
  served: UtensilsCrossed,
  cancelled: ClipboardCheck,
}

/** Received → Preparing → … with the time each step was reached. */
export function StatusStepper({ order }: { order: CustomerOrder }) {
  const { t } = useTranslation()
  const { clock } = useLocale()
  const flow = STATUS_FLOW[order.orderType]
  const currentIndex = flow.indexOf(order.status)
  const reachedAt = new Map(order.statusHistory.map((h) => [h.status, h.at]))

  return (
    <ol className="relative space-y-0" aria-label={t('shop.order.progress')}>
      {flow.map((status, i) => {
        const done = i < currentIndex || (i === currentIndex && i === flow.length - 1)
        const current = i === currentIndex && !done
        const Icon = done ? Check : STATUS_ICONS[status]
        const at = reachedAt.get(status)
        return (
          <li
            key={status}
            className="relative flex gap-4 pb-6 last:pb-0"
            aria-current={current ? 'step' : undefined}
          >
            {i < flow.length - 1 && (
              <span
                aria-hidden
                className="absolute start-[19px] top-10 h-[calc(100%-2.5rem)] w-0.5 bg-border"
              >
                <m.span
                  className="block w-full origin-top bg-primary"
                  initial={false}
                  animate={{ height: i < currentIndex ? '100%' : '0%' }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                />
              </span>
            )}
            <span className="relative">
              {current && (
                <span
                  aria-hidden
                  className="absolute inset-0 animate-ping rounded-full bg-primary/30 motion-reduce:hidden"
                />
              )}
              <m.span
                initial={false}
                animate={{ scale: current ? 1.06 : 1 }}
                className={cn(
                  'relative grid size-10 place-items-center rounded-full border-2 transition-colors',
                  done && 'border-primary bg-primary text-primary-foreground',
                  current && 'border-primary bg-background text-primary',
                  !done && !current && 'border-border bg-background text-muted-foreground',
                )}
              >
                <Icon className="size-5" aria-hidden />
              </m.span>
            </span>
            <div className="pt-1.5">
              <p className={cn('font-semibold', !done && !current && 'text-muted-foreground')}>
                {t(`shop.status.${status}`)}
              </p>
              <p className="text-sm text-muted-foreground">
                {at ? clock(at) : current ? t('shop.order.inProgress') : t('shop.order.upNext')}
                <span className="sr-only">
                  {' '}
                  {done
                    ? t('shop.order.stepDone')
                    : current
                      ? t('shop.order.stepCurrent')
                      : t('shop.order.stepPending')}
                </span>
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
