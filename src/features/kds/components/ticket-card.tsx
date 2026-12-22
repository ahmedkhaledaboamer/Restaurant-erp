import { AlertTriangle, Check, ChefHat, CircleDashed, RotateCcw, StickyNote } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ORDER_TYPE_ICON } from '@/features/orders/components/order-badges'
import type { KitchenStatus } from '@/features/orders/schemas/order.schema'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { formatElapsed } from '../lib/kds-prefs'
import {
  timerTone,
  type KdsPrefs,
  type KdsTicket,
  type KdsTicketItem,
  type KdsView,
  type StationProgress,
  type TimerTone,
} from '../schemas/kds.schema'

const TONE: Record<TimerTone, string> = {
  ok: 'bg-success text-success-foreground',
  warn: 'bg-warning text-warning-foreground',
  late: 'bg-destructive text-destructive-foreground',
}

const PROGRESS: Record<StationProgress, string> = {
  pending: 'border-muted-foreground/40 text-muted-foreground',
  preparing: 'border-warning text-warning',
  ready: 'border-success bg-success/15 text-success',
  served: 'border-muted bg-muted text-muted-foreground',
}

/** Tap cycles an item: new → preparing → ready (→ back to preparing to correct a mistake). */
export const nextItemStatus = (status: KitchenStatus): KitchenStatus | null =>
  status === 'new'
    ? 'preparing'
    : status === 'preparing'
      ? 'ready'
      : status === 'ready'
        ? 'preparing'
        : null

interface TicketCardProps {
  ticket: KdsTicket
  view: KdsView
  now: number
  prefs: Pick<KdsPrefs, 'warnRatio' | 'lateMinutes'>
  fresh: boolean
  canEdit: boolean
  canBump: boolean
  onItem: (ticket: KdsTicket, item: KdsTicketItem) => void
  onBump: (ticket: KdsTicket) => void
  onServe: (ticket: KdsTicket) => void
  onRecall: (ticket: KdsTicket) => void
}

export const TicketCard = memo(function TicketCard({
  ticket,
  view,
  now,
  prefs,
  fresh,
  canEdit,
  canBump,
  onItem,
  onBump,
  onServe,
  onRecall,
}: TicketCardProps) {
  const { t } = useTranslation()
  const { localized, pick, time } = useLocale()
  const elapsed = now - new Date(ticket.sentAt).getTime()
  const live = ticket.items.filter((i) => !i.voidedAt)
  const allReady =
    live.length > 0 && live.every((i) => i.status === 'ready' || i.status === 'served')
  const tone = allReady ? 'ok' : timerTone(elapsed / 60_000, ticket.prepMinutes, prefs)
  const TypeIcon = ORDER_TYPE_ICON[ticket.type]
  const where =
    ticket.tableNumber != null
      ? t('kds.table', { number: ticket.tableNumber })
      : ticket.type === 'aggregator' || ticket.type === 'online'
        ? t(`ops.source.${ticket.source}`)
        : t(`ops.type.${ticket.type}`)

  return (
    <article
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border-2 bg-card shadow-sm',
        fresh
          ? 'animate-pulse border-primary ring-4 ring-primary/40 motion-reduce:animate-none'
          : 'border-border',
        tone === 'late' && !fresh && 'border-destructive',
      )}
      aria-label={t('kds.ticketLabel', { number: ticket.orderNumber, where })}
      data-testid="kds-ticket"
      data-tone={tone}
    >
      <header className={cn('flex items-start gap-2 px-3 py-2', TONE[tone])}>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-xl font-black tabular-nums">
            #{ticket.orderNumber}
            {ticket.isAddition && (
              <span className="rounded-md bg-background/90 px-1.5 py-0.5 text-xs font-black uppercase text-foreground">
                {t('kds.added', { round: ticket.round })}
              </span>
            )}
          </p>
          <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
            <TypeIcon className="size-4 shrink-0" aria-hidden />
            {where}
            {ticket.guests > 0 &&
              ticket.tableNumber != null &&
              ` · ${t('kds.guests', { count: ticket.guests })}`}
          </p>
          <p className="truncate text-xs opacity-90">
            {ticket.waiterName ?? ticket.customerName ?? '—'} · {time(ticket.sentAt)}
          </p>
        </div>
        <p className="shrink-0 text-2xl font-black tabular-nums" aria-label={t('kds.elapsed')}>
          {formatElapsed(elapsed)}
        </p>
      </header>

      {ticket.notes && (
        <p className="flex items-start gap-2 border-b bg-warning/20 px-3 py-2 text-sm font-semibold">
          <StickyNote className="mt-0.5 size-4 shrink-0" aria-hidden />
          {ticket.notes}
        </p>
      )}

      {view === 'expo' && Object.keys(ticket.stations).length > 0 && (
        <ul className="flex flex-wrap gap-1.5 border-b px-3 py-2">
          {(Object.entries(ticket.stations) as [string, StationProgress][]).map(
            ([station, progress]) => (
              <li
                key={station}
                className={cn(
                  'rounded-full border-2 px-2.5 py-0.5 text-xs font-bold',
                  PROGRESS[progress],
                )}
              >
                {t(`ops.station.${station}`)} · {t(`kds.progress.${progress}`)}
              </li>
            ),
          )}
        </ul>
      )}

      <ul className="flex-1 divide-y">
        {ticket.items.map((item) => {
          const voided = Boolean(item.voidedAt)
          const next = nextItemStatus(item.status)
          const interactive = canEdit && view === 'kitchen' && !voided && next !== null
          return (
            <li key={item.id}>
              <button
                type="button"
                disabled={!interactive}
                onClick={() => onItem(ticket, item)}
                className={cn(
                  'flex min-h-14 w-full items-start gap-3 px-3 py-2 text-start transition enabled:active:bg-muted disabled:cursor-default',
                  item.status === 'preparing' && 'border-s-4 border-s-warning bg-warning/10',
                  item.status === 'ready' && 'border-s-4 border-s-success bg-success/10',
                  (item.status === 'served' || voided) && 'opacity-60',
                )}
                data-testid="kds-item"
                data-status={item.status}
              >
                <span
                  className={cn(
                    'min-w-8 text-2xl font-black tabular-nums',
                    voided && 'line-through',
                  )}
                >
                  {item.quantity}×
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      'block text-lg font-bold leading-tight',
                      voided && 'line-through',
                    )}
                  >
                    {localized(item)}
                    {item.sizeNameEn && (
                      <span className="font-semibold text-muted-foreground">
                        {' '}
                        · {pick(item.sizeNameEn, item.sizeNameAr ?? '')}
                      </span>
                    )}
                  </span>
                  {item.modifiers.length > 0 && (
                    <span className="block text-base leading-snug text-muted-foreground">
                      {item.modifiers.map((m) => localized(m)).join(', ')}
                    </span>
                  )}
                  {(item.seat != null || item.course != null) && (
                    <span className="block text-xs font-semibold text-muted-foreground">
                      {item.seat != null && t('kds.seat', { seat: item.seat })}
                      {item.seat != null && item.course != null && ' · '}
                      {item.course != null && t('kds.course', { course: item.course })}
                    </span>
                  )}
                  {item.note && (
                    <span
                      className={cn(
                        'mt-1 flex items-start gap-1.5 rounded-md px-2 py-1 text-sm font-bold',
                        item.allergy
                          ? 'bg-destructive text-destructive-foreground'
                          : 'bg-warning/25',
                      )}
                    >
                      {item.allergy && (
                        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                      )}
                      {item.allergy && `${t('kds.allergy')}: `}
                      {item.note}
                    </span>
                  )}
                  {!item.note && item.allergy && (
                    <span className="mt-1 flex items-center gap-1.5 rounded-md bg-destructive px-2 py-1 text-sm font-bold text-destructive-foreground">
                      <AlertTriangle className="size-4" aria-hidden />
                      {t('kds.allergy')}
                    </span>
                  )}
                  {voided && (
                    <span className="mt-1 inline-block rounded-md bg-destructive px-2 py-0.5 text-xs font-black uppercase text-destructive-foreground">
                      {t('kds.voided')}
                    </span>
                  )}
                </span>
                {!voided && <ItemStatusIcon status={item.status} />}
                {interactive && (
                  <span className="sr-only">
                    {t('kds.itemAction', {
                      name: localized(item),
                      status: t(`ops.kitchen.${next}`),
                    })}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>

      <footer className="border-t p-2">
        {view === 'kitchen' && canBump && (
          <Button
            size="xl"
            className="h-14 w-full text-lg"
            variant={allReady ? 'default' : 'secondary'}
            onClick={() => onBump(ticket)}
            data-testid="kds-bump"
          >
            <Check />
            {t('kds.bump')}
          </Button>
        )}
        {view === 'expo' && canBump && (
          <Button
            size="xl"
            className="h-14 w-full text-lg"
            variant={allReady ? 'default' : 'secondary'}
            onClick={() => onServe(ticket)}
            data-testid="kds-serve"
          >
            <Check />
            {ticket.fulfilment === 'dineIn' ? t('kds.served') : t('kds.handedOver')}
          </Button>
        )}
        {view === 'recall' && canBump && (
          <Button
            size="xl"
            variant="outline"
            className="h-14 w-full text-lg"
            onClick={() => onRecall(ticket)}
            data-testid="kds-recall"
          >
            <RotateCcw />
            {t('kds.recallTicket')}
          </Button>
        )}
      </footer>
    </article>
  )
})

function ItemStatusIcon({ status }: { status: KitchenStatus }) {
  const { t } = useTranslation()
  const label = t(`ops.kitchen.${status}`)
  if (status === 'ready' || status === 'served')
    return (
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full bg-success text-success-foreground"
        title={label}
      >
        <Check className="size-5" aria-hidden />
        <span className="sr-only">{label}</span>
      </span>
    )
  if (status === 'preparing')
    return (
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full bg-warning text-warning-foreground"
        title={label}
      >
        <ChefHat className="size-5" aria-hidden />
        <span className="sr-only">{label}</span>
      </span>
    )
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-dashed text-muted-foreground"
      title={label}
    >
      <CircleDashed className="size-5" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  )
}
