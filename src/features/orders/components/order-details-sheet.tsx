import { useNavigate } from '@tanstack/react-router'
import type { TFunction } from 'i18next'
import {
  Ban,
  Bike,
  ChefHat,
  CircleCheck,
  CircleDollarSign,
  ClipboardList,
  HandPlatter,
  PauseCircle,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Send,
  Undo2,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { usePrintPreview } from '@/features/receipts/components/print-preview-dialog'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { useOrder } from '../api/use-ops'
import { reasonLabel } from '../lib/labels'
import type { OrderListRow } from '../schemas/ops.schema'
import { isOrderClosed } from '../schemas/order.schema'
import {
  KitchenStatusBadge,
  OfflineBadge,
  OrderStatusBadge,
  OrderTypeLabel,
  PaymentMethodBadge,
} from './order-badges'
import { RefundDialog } from './refund-dialog'

interface TimelineEntry {
  at: string
  icon: typeof Plus
  label: string
  detail?: string
  tone?: 'default' | 'success' | 'destructive' | 'info'
}

/** The order's story, rebuilt from its timestamps (created, sent, ready, paid, refunded…). */
export function orderTimeline(
  order: OrderListRow,
  t: TFunction,
  money: (n: number) => string,
  pick: (en: string, ar: string) => string,
) {
  const entries: TimelineEntry[] = [
    {
      at: order.createdAt,
      icon: Plus,
      label: t('orders.timeline.created'),
      detail: order.cashier?.name ?? order.waiter?.name ?? t(`ops.source.${order.source}`),
    },
  ]
  const rounds = [...new Set(order.items.filter((i) => i.round > 0).map((i) => i.round))].sort(
    (a, b) => a - b,
  )
  for (const round of rounds) {
    const items = order.items.filter((i) => i.round === round)
    const sentAt = items
      .map((i) => i.sentAt)
      .filter(Boolean)
      .sort()[0]
    if (sentAt)
      entries.push({
        at: sentAt,
        icon: Send,
        label: t('orders.timeline.sent', { round }),
        detail: t('orders.timeline.items', { count: items.reduce((n, i) => n + i.quantity, 0) }),
      })
    const live = items.filter((i) => i.kitchenStatus !== 'voided')
    const ready = live.map((i) => i.readyAt)
    if (live.length && ready.every(Boolean))
      entries.push({
        at: ready.sort().at(-1)!,
        icon: ChefHat,
        label: t('orders.timeline.ready', { round }),
        tone: 'success',
      })
    const served = live.map((i) => i.servedAt)
    if (live.length && served.every(Boolean))
      entries.push({
        at: served.sort().at(-1)!,
        icon: HandPlatter,
        label: t('orders.timeline.served', { round }),
      })
  }
  for (const item of order.items)
    if (item.voidedAt)
      entries.push({
        at: item.voidedAt,
        icon: Ban,
        label: t('orders.timeline.voided', { item: pick(item.nameEn, item.nameAr) }),
        detail: [reasonLabel('voidReason', item.voidReason), item.voidedBy?.name]
          .filter(Boolean)
          .join(' · '),
        tone: 'destructive',
      })
  if (order.heldAt)
    entries.push({ at: order.heldAt, icon: PauseCircle, label: t('orders.timeline.held') })
  if (order.delivery?.assignedAt)
    entries.push({
      at: order.delivery.assignedAt,
      icon: Bike,
      label: t('orders.timeline.assigned'),
      detail: order.delivery.driverName ?? undefined,
    })
  if (order.delivery?.outAt)
    entries.push({ at: order.delivery.outAt, icon: Bike, label: t('orders.timeline.out') })
  if (order.delivery?.deliveredAt)
    entries.push({
      at: order.delivery.deliveredAt,
      icon: CircleCheck,
      label: t('orders.timeline.delivered'),
      tone: 'success',
    })
  if (order.pickedUpAt)
    entries.push({
      at: order.pickedUpAt,
      icon: CircleCheck,
      label: t('orders.timeline.pickedUp'),
      tone: 'success',
    })
  for (const p of order.payments)
    entries.push({
      at: p.createdAt,
      icon: CircleDollarSign,
      label: t('orders.timeline.paid', {
        amount: money(p.amount),
        method: t(`ops.method.${p.method}`),
      }),
      detail: [p.splitLabel, p.by.name].filter(Boolean).join(' · '),
      tone: 'success',
    })
  for (const r of order.refunds)
    entries.push({
      at: r.createdAt,
      icon: Undo2,
      label: t('orders.timeline.refunded', { amount: money(r.amount) }),
      detail: [
        reasonLabel('refundReason', r.reason),
        t('orders.timeline.approvedBy', { name: r.approvedBy.name }),
      ].join(' · '),
      tone: 'destructive',
    })
  if (order.cancelledAt)
    entries.push({
      at: order.cancelledAt,
      icon: Ban,
      label: t('orders.timeline.cancelled'),
      detail: reasonLabel('cancelReason', order.cancelReason),
      tone: 'destructive',
    })
  return entries.sort((a, b) => a.at.localeCompare(b.at))
}

/** Orders list drawer: everything about one order, with reprint, KOT, refund and "open in POS". */
export function OrderDetailsSheet({
  orderId,
  onClose,
}: {
  orderId: string | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const order = useOrder(orderId)
  return (
    <Sheet open={Boolean(orderId)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="end" className="sm:max-w-xl" data-testid="order-details">
        {order.data ? (
          <OrderDetails order={order.data} onClose={onClose} />
        ) : order.isError ? (
          <>
            <SheetHeader>
              <SheetTitle>{t('orders.details.title')}</SheetTitle>
            </SheetHeader>
            <SheetBody>
              <ErrorState
                compact
                error={order.error}
                onRetry={() => void order.refetch()}
                retrying={order.isFetching}
              />
            </SheetBody>
          </>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle>
                <Skeleton className="h-7 w-40" />
              </SheetTitle>
              <SheetDescription className="sr-only">{t('common.loading')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function OrderDetails({ order, onClose }: { order: OrderListRow; onClose: () => void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { currency, localized, dateTime, time, pick } = locale
  const navigate = useNavigate()
  const print = usePrintPreview()
  const [refunding, setRefunding] = useState(false)
  const canRefund = usePermission(['pos.refund', 'orders.refund'], 'any')
  const canPos = usePermission('pos.view')
  const refundable = order.totals.paid - order.totals.refunded > 0.004
  const lastRound = Math.max(0, ...order.items.map((i) => i.round))
  const timeline = orderTimeline(order, t, currency, pick)
  const totals = order.totals

  return (
    <>
      <SheetHeader>
        <SheetTitle className="flex flex-wrap items-center gap-2">
          {t('orders.details.number', { number: order.number })}
          <OrderStatusBadge status={order.status} />
          {order.offline && <OfflineBadge />}
        </SheetTitle>
        <SheetDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <OrderTypeLabel type={order.type} source={order.source} />
          <span>{dateTime(order.createdAt)}</span>
        </SheetDescription>
      </SheetHeader>
      <SheetBody className="space-y-6">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          {order.tableNumber != null && (
            <Meta label={t('orders.columns.table')}>
              {t('tables.table', { number: order.tableNumber })} ·{' '}
              {t('tables.guestsCount', { count: order.guests })}
            </Meta>
          )}
          {order.customer && (
            <Meta label={t('orders.columns.customer')}>
              {order.customer.name}
              <span className="block text-xs text-muted-foreground" dir="ltr">
                {locale.phone(order.customer.phone)}
              </span>
            </Meta>
          )}
          {order.address && (
            <Meta label={t('orders.details.address')} wide>
              {[
                order.address.building,
                order.address.apartment,
                order.address.street,
                order.address.landmark,
              ]
                .filter(Boolean)
                .join(', ')}
            </Meta>
          )}
          {order.aggregatorRef && (
            <Meta label={t('orders.details.reference')}>{order.aggregatorRef}</Meta>
          )}
          {order.cashier && <Meta label={t('orders.columns.cashier')}>{order.cashier.name}</Meta>}
          {order.waiter && <Meta label={t('orders.columns.waiter')}>{order.waiter.name}</Meta>}
          {order.delivery?.driverName && (
            <Meta label={t('orders.details.driver')}>{order.delivery.driverName}</Meta>
          )}
          {order.notes && (
            <Meta label={t('orders.details.notes')} wide>
              {order.notes}
            </Meta>
          )}
        </dl>

        <section>
          <h3 className="mb-2 text-sm font-semibold">{t('orders.details.items')}</h3>
          <ul className="divide-y rounded-xl border">
            {order.items.map((item) => {
              const voided = item.kitchenStatus === 'voided'
              return (
                <li key={item.id} className="flex items-start gap-3 px-3 py-2 text-sm">
                  <span className={cn('font-semibold tabular-nums', voided && 'line-through')}>
                    {item.quantity}×
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        'block font-medium',
                        voided && 'text-muted-foreground line-through',
                      )}
                    >
                      {localized(item)}
                      {item.sizeNameEn && ` · ${pick(item.sizeNameEn, item.sizeNameAr ?? '')}`}
                    </span>
                    {item.modifiers.length > 0 && (
                      <span className="block text-xs text-muted-foreground">
                        {item.modifiers.map((m) => localized(m)).join(', ')}
                      </span>
                    )}
                    {item.note && (
                      <span
                        className={cn(
                          'block text-xs',
                          item.allergy ? 'font-semibold text-destructive' : 'text-muted-foreground',
                        )}
                      >
                        {item.note}
                      </span>
                    )}
                    {voided && item.voidReason && (
                      <span className="block text-xs text-destructive">
                        {reasonLabel('voidReason', item.voidReason)}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={cn('tabular-nums', voided && 'text-muted-foreground line-through')}
                    >
                      {currency(item.unitPrice * item.quantity)}
                    </span>
                    {item.round > 0 && <KitchenStatusBadge status={item.kitchenStatus} />}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="space-y-1 text-sm">
          <Line label={t('receipts.subtotal')} value={currency(totals.subtotal)} />
          {totals.discount > 0 && (
            <Line label={t('receipts.discount')} value={`− ${currency(totals.discount)}`} />
          )}
          {totals.serviceCharge > 0 && (
            <Line
              label={t('receipts.serviceCharge', { rate: totals.serviceChargeRate })}
              value={currency(totals.serviceCharge)}
            />
          )}
          {totals.deliveryFee > 0 && (
            <Line label={t('receipts.deliveryFee')} value={currency(totals.deliveryFee)} />
          )}
          <Line
            label={t(totals.vatIncluded ? 'receipts.vatIncluded' : 'receipts.vat', {
              rate: totals.vatRate,
            })}
            value={currency(totals.vat)}
          />
          <Line label={t('receipts.total')} value={currency(totals.total)} strong />
          {totals.paid > 0 && (
            <Line label={t('orders.details.paid')} value={currency(totals.paid)} />
          )}
          {totals.tips > 0 && <Line label={t('receipts.tip')} value={currency(totals.tips)} />}
          {totals.refunded > 0 && (
            <Line label={t('orders.details.refunded')} value={`− ${currency(totals.refunded)}`} />
          )}
          {totals.due > 0 && !isOrderClosed(order) && (
            <Line label={t('orders.details.due')} value={currency(totals.due)} strong />
          )}
        </section>

        {order.payments.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold">{t('orders.details.payments')}</h3>
            <ul className="space-y-1.5 text-sm">
              {order.payments.map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-xl border px-3 py-2">
                  <PaymentMethodBadge method={p.method} />
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {time(p.createdAt)} · {p.by.name}
                    {p.cardLast4 && ` · •••• ${p.cardLast4}`}
                    {p.splitLabel && ` · ${p.splitLabel}`}
                  </span>
                  <span className="font-semibold tabular-nums">{currency(p.amount)}</span>
                </li>
              ))}
              {order.refunds.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-2 rounded-xl border border-destructive/30 px-3 py-2"
                >
                  <Badge variant="destructive">{t('orders.details.refund')}</Badge>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {time(r.createdAt)} · {reasonLabel('refundReason', r.reason)}
                  </span>
                  <span className="font-semibold tabular-nums text-destructive">
                    − {currency(r.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="mb-3 text-sm font-semibold">{t('orders.details.timeline')}</h3>
          <ol className="relative space-y-4 border-s ps-5" data-testid="order-timeline">
            {timeline.map((entry, i) => {
              const Icon = entry.icon
              return (
                <li key={i} className="relative">
                  <span
                    className={cn(
                      'absolute -start-[31px] grid size-6 place-items-center rounded-full border bg-background',
                      entry.tone === 'success' && 'border-success text-success',
                      entry.tone === 'destructive' && 'border-destructive text-destructive',
                    )}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <p className="text-sm font-medium">{entry.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {dateTime(entry.at)}
                    {entry.detail && ` · ${entry.detail}`}
                  </p>
                </li>
              )
            })}
          </ol>
        </section>
      </SheetBody>
      <SheetFooter className="grid grid-cols-2 gap-2 sm:flex-none">
        <Button
          variant="outline"
          size="lg"
          onClick={() => print.open({ kind: 'receipt', order, reprint: true })}
          data-testid="order-reprint"
        >
          <ReceiptText />
          {t('orders.details.reprint')}
        </Button>
        <Button
          variant="outline"
          size="lg"
          disabled={lastRound === 0}
          onClick={() => print.open({ kind: 'kot', order, round: lastRound })}
        >
          <Printer />
          {t('orders.details.kot')}
        </Button>
        {canRefund && order.payments.length > 0 && (
          <Button
            variant="outline"
            size="lg"
            className="text-destructive"
            disabled={!refundable}
            onClick={() => setRefunding(true)}
            data-testid="order-refund"
          >
            <RotateCcw />
            {t('orders.details.refund')}
          </Button>
        )}
        {canPos && !isOrderClosed(order) && (
          <Button
            size="lg"
            onClick={() => {
              onClose()
              void navigate({ to: '/pos', search: { orderId: order.id } })
            }}
          >
            <ClipboardList />
            {t('orders.details.openInPos')}
          </Button>
        )}
      </SheetFooter>
      {refunding && <RefundDialog order={order} onClose={() => setRefunding(false)} />}
      {print.dialog}
    </>
  )
}

function Meta({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn('rounded-xl bg-muted/50 p-3', wide && 'col-span-2')}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-4', strong && 'text-base font-bold')}>
      <span className={strong ? undefined : 'text-muted-foreground'}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}
