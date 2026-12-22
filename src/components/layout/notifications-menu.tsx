import { useNavigate } from '@tanstack/react-router'
import {
  Bell,
  BellOff,
  CalendarCheck2,
  CalendarClock,
  CheckCheck,
  Clock4,
  FileWarning,
  IdCard,
  type LucideIcon,
  PackageMinus,
  PackageX,
  ReceiptText,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Plane,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { SimpleTooltip } from '@/components/ui/tooltip'
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '@/features/notifications/api/use-notifications'
import type { NotificationKind } from '@/features/notifications/schemas/notification.schema'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'

const KIND: Record<NotificationKind, { icon: LucideIcon; className: string }> = {
  newOrder: { icon: ReceiptText, className: 'bg-primary/10 text-primary' },
  lowStock: { icon: PackageMinus, className: 'bg-warning/10 text-warning' },
  reservation: { icon: CalendarCheck2, className: 'bg-info/10 text-info' },
  refundRequest: { icon: RotateCcw, className: 'bg-destructive/10 text-destructive' },
  shiftStart: { icon: Clock4, className: 'bg-success/10 text-success' },
  systemUpdate: { icon: Sparkles, className: 'bg-muted text-muted-foreground' },
  outOfStock: { icon: PackageX, className: 'bg-destructive/10 text-destructive' },
  expiringStock: { icon: CalendarClock, className: 'bg-warning/10 text-warning' },
  priceIncrease: { icon: TrendingUp, className: 'bg-info/10 text-info' },
  invoiceOverdue: { icon: FileWarning, className: 'bg-destructive/10 text-destructive' },
  documentExpiry: { icon: IdCard, className: 'bg-warning/10 text-warning' },
  leaveRequest: { icon: Plane, className: 'bg-info/10 text-info' },
}

export function NotificationsMenu() {
  const { t } = useTranslation()
  const { relative, currency } = useLocale()
  const { data, isPending } = useNotifications()
  const markAll = useMarkAllNotificationsRead()
  const markOne = useMarkNotificationRead()
  const unread = data?.filter((n) => !n.read).length ?? 0
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <SimpleTooltip label={t('notifications.title')}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={
              unread ? t('notifications.unreadLabel', { count: unread }) : t('notifications.title')
            }
          >
            <Bell className="text-muted-foreground" />
            {unread > 0 && (
              <span className="absolute end-1.5 top-1.5 grid min-w-4 animate-pop-in place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground ring-2 ring-background">
                {unread}
              </span>
            )}
          </Button>
        </PopoverTrigger>
      </SimpleTooltip>
      <PopoverContent align="end" className="w-[360px] max-w-[calc(100vw-1.5rem)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="text-sm font-semibold">{t('notifications.title')}</p>
            <p className="text-xs text-muted-foreground">
              {t('notifications.unread', { count: unread })}
            </p>
          </div>
          <Button variant="ghost" size="sm" disabled={!unread} onClick={() => markAll.mutate()}>
            <CheckCheck />
            {t('notifications.markAllRead')}
          </Button>
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {isPending ? (
            <div className="space-y-4 p-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="size-9 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : !data?.length ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <BellOff className="size-6 text-muted-foreground" />
              <p className="text-sm font-medium">{t('notifications.emptyTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('notifications.emptyDescription')}</p>
            </div>
          ) : (
            <ul className="divide-y">
              {data.map((n) => {
                const kind = KIND[n.kind]
                const params = {
                  ...n.params,
                  amount:
                    typeof n.params.amount === 'number'
                      ? currency(n.params.amount)
                      : n.params.amount,
                }
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!n.read) markOne.mutate(n.id)
                        if (n.link) {
                          setOpen(false)
                          const [to, qs] = n.link.split('?')
                          void navigate({
                            to,
                            search: Object.fromEntries(new URLSearchParams(qs ?? '')),
                          })
                        }
                      }}
                      className={cn(
                        'flex w-full gap-3 px-4 py-3 text-start transition-colors hover:bg-muted/50',
                        !n.read && 'bg-primary/[0.03]',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-9 shrink-0 place-items-center rounded-lg',
                          kind.className,
                        )}
                      >
                        <kind.icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="block text-sm font-medium">
                          {t(`notifications.kinds.${n.kind}.title`, params)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t(`notifications.kinds.${n.kind}.body`, params)}
                        </span>
                        <span className="block text-[11px] text-muted-foreground/80">
                          {relative(n.createdAt)}
                        </span>
                      </span>
                      {!n.read && (
                        <span
                          className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
                          aria-label={t('notifications.unreadDot')}
                        />
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
