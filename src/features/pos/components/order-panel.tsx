import {
  BellRing,
  ChefHat,
  CirclePause,
  CreditCard,
  EllipsisVertical,
  FilePlus2,
  History,
  Keyboard,
  Pencil,
  Percent,
  Printer,
  ReceiptText,
  ShoppingCart,
  XCircle,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { EmptyState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Kbd } from '@/components/ui/kbd'
import {
  OfflineBadge,
  OrderStatusBadge,
  OrderTypeLabel,
} from '@/features/orders/components/order-badges'
import { useOfflineQueue } from '@/features/orders/lib/offline-queue'
import { isOrderClosed, type OrderItem } from '@/features/orders/schemas/order.schema'
import { usePrintPreview } from '@/features/receipts/components/print-preview-dialog'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { opsApi } from '@/services/api'
import { OrderLine } from './order-line'
import { usePos } from './pos-context'

function TotalsBlock() {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const { order } = usePos()
  const x = order.totals
  const row = (label: string, value: string, className?: string) => (
    <div className={cn('flex justify-between gap-3', className)}>
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
  return (
    <div className="space-y-1 border-t px-4 py-3 text-sm" data-testid="order-totals">
      {row(t('pos.totals.subtotal'), currency(x.subtotal))}
      {x.discount > 0 &&
        row(t('pos.totals.discount'), `−${currency(x.discount)}`, 'text-gold-text')}
      {x.serviceCharge > 0 &&
        row(t('pos.totals.service', { rate: x.serviceChargeRate }), currency(x.serviceCharge))}
      {x.deliveryFee > 0 && row(t('pos.totals.delivery'), currency(x.deliveryFee))}
      {row(
        t(x.vatIncluded ? 'pos.totals.vatIncluded' : 'pos.totals.vat', { rate: x.vatRate }),
        currency(x.vat),
      )}
      <div className="flex items-baseline justify-between gap-3 pt-1 text-lg font-bold">
        <span>{t('pos.totals.total')}</span>
        <span className="tabular-nums" data-testid="order-total">
          {currency(x.total)}
        </span>
      </div>
      {x.paid > 0 && (
        <>
          {row(t('pos.totals.paid'), currency(x.paid), 'text-success')}
          <div className="flex justify-between font-semibold">
            <span>{t('pos.totals.due')}</span>
            <span className="tabular-nums">{currency(x.due)}</span>
          </div>
        </>
      )}
    </div>
  )
}

/** Seat / course for the next lines (dine-in). */
function SeatCourseBar() {
  const { t } = useTranslation()
  const { state, dispatch } = usePos()
  if (state.setup.type !== 'dine_in') return null
  const seats = Array.from(
    { length: Math.min(12, Math.max(1, state.setup.guests)) },
    (_, i) => i + 1,
  )
  const chip = (active: boolean) =>
    cn(
      'grid h-10 min-w-10 shrink-0 place-items-center rounded-lg border px-2 text-sm font-medium transition',
      active ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
    )
  return (
    <div className="space-y-1.5 border-b px-4 py-2">
      <div className="flex items-center gap-1.5 overflow-x-auto">
        <span className="w-14 shrink-0 text-xs text-muted-foreground">{t('pos.panel.seat')}</span>
        <button
          type="button"
          className={chip(state.seat == null)}
          onClick={() => dispatch({ type: 'seat', seat: null })}
        >
          {t('pos.panel.shared')}
        </button>
        {seats.map((s) => (
          <button
            key={s}
            type="button"
            className={chip(state.seat === s)}
            onClick={() => dispatch({ type: 'seat', seat: s })}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <span className="w-14 shrink-0 text-xs text-muted-foreground">{t('pos.panel.course')}</span>
        <button
          type="button"
          className={chip(state.course == null)}
          onClick={() => dispatch({ type: 'course', course: null })}
        >
          —
        </button>
        {[1, 2, 3].map((c) => (
          <button
            key={c}
            type="button"
            className={chip(state.course === c)}
            onClick={() => dispatch({ type: 'course', course: c })}
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  )
}

function PanelHeader() {
  const { t } = useTranslation()
  const { localized, phone } = useLocale()
  const { state, saved, openDialog, menu } = usePos()
  const pending = useOfflineQueue()
  const { setup } = state
  const isPending = saved ? pending.some((a) => a.orderId === saved.id) : false
  const detail =
    setup.type === 'dine_in'
      ? setup.tableNumber != null
        ? t('pos.panel.tableGuests', { table: setup.tableNumber, count: setup.guests })
        : t('pos.panel.chooseTable')
      : setup.type === 'aggregator'
        ? setup.aggregatorRef
          ? `${t(`ops.source.${setup.source}`)} · ${setup.aggregatorRef}`
          : t('pos.panel.enterReference')
        : setup.customer?.name || setup.customer?.phone
          ? [setup.customer?.name, setup.customer?.phone ? phone(setup.customer.phone) : null]
              .filter(Boolean)
              .join(' · ')
          : setup.type === 'delivery'
            ? t('pos.panel.addCustomer')
            : t('pos.panel.walkIn')
  const zone = setup.address ? menu.zones.find((z) => z.id === setup.address!.zoneId) : null
  return (
    <div className="flex items-start gap-2 border-b px-4 py-3">
      <button
        type="button"
        onClick={() => openDialog({ kind: 'setup' })}
        className="flex min-h-12 min-w-0 flex-1 flex-col items-start justify-center rounded-lg text-start"
        data-testid="order-setup-button"
      >
        <span className="flex flex-wrap items-center gap-2 font-semibold">
          <OrderTypeLabel type={setup.type} source={setup.source} />
          {saved && <span className="text-muted-foreground">#{saved.number}</span>}
          {saved && <OrderStatusBadge status={saved.status} />}
          {isPending && <OfflineBadge />}
          {saved?.heldAt && <Badge variant="warning">{t('pos.panel.held')}</Badge>}
        </span>
        <span className="truncate text-sm text-muted-foreground">
          {detail}
          {zone ? ` · ${localized(zone)}` : ''}
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="size-12"
        onClick={() => openDialog({ kind: 'setup' })}
        aria-label={t('pos.panel.editSetup')}
      >
        <Pencil />
      </Button>
    </div>
  )
}

/** The ticket: lines grouped by kitchen round, totals and the big action buttons. */
export function OrderPanel({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const pos = usePos()
  const { state, dispatch, order, saved, actions, canPay, openDialog, run, newOrder } = pos
  const print = usePrintPreview()
  const closed = saved ? isOrderClosed(saved) : false

  const draftKeys = new Set(state.lines.map((l) => l.key))
  const rounds = [...new Set(order.items.map((i) => i.round))].sort((a, b) => a - b)
  const sentRounds = rounds.filter((r) => r > 0)
  const unsent = order.items.filter((i) => i.round === 0)
  const hasUnsent = unsent.length > 0
  const lastRound = sentRounds.at(-1)

  const onSwipe = (item: OrderItem) => {
    if (draftKeys.has(item.id)) dispatch({ type: 'remove', key: item.id })
    else if (item.round === 0 && saved) void actions.removeItem(saved.id, item.id)
    else openDialog({ kind: 'line', key: item.id })
  }
  const onQuantity = (item: OrderItem, quantity: number) => {
    if (draftKeys.has(item.id)) dispatch({ type: 'update', key: item.id, patch: { quantity } })
    else if (saved) void actions.updateItem(saved.id, item.id, { quantity })
  }

  const renderLines = (items: OrderItem[]) =>
    items.map((item) => (
      <OrderLineRow
        key={item.id}
        item={item}
        draft={draftKeys.has(item.id)}
        readOnly={closed}
        onSwipe={() => onSwipe(item)}
        onQuantity={(q) => onQuantity(item, q)}
      />
    ))

  return (
    <section
      aria-label={t('pos.panel.title')}
      className={cn('flex min-h-0 flex-col bg-card', className)}
      data-testid="order-panel"
    >
      <PanelHeader />
      <SeatCourseBar />
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {order.items.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title={t('pos.panel.empty')}
            description={t('pos.panel.emptyHint')}
            compact
          />
        ) : (
          <div className="space-y-3">
            {sentRounds.map((round) => {
              const items = order.items.filter((i) => i.round === round)
              return (
                <div key={round}>
                  <p className="mb-1.5 flex items-center gap-1.5 px-1 text-xs font-medium text-muted-foreground">
                    <ChefHat className="size-3.5" />
                    {t(round > 1 ? 'pos.panel.roundAdded' : 'pos.panel.roundSent', { round })}
                  </p>
                  <ul className="space-y-1.5">{renderLines(items)}</ul>
                </div>
              )
            })}
            {hasUnsent && (
              <div>
                {sentRounds.length > 0 && (
                  <p className="mb-1.5 px-1 text-xs font-medium text-info">
                    {t('pos.panel.notSent')}
                  </p>
                )}
                <ul className="space-y-1.5">{renderLines(unsent)}</ul>
              </div>
            )}
          </div>
        )}
      </div>
      <TotalsBlock />
      <div className="space-y-2 border-t p-3">
        <div className="grid grid-cols-4 gap-2">
          <Button
            variant="outline"
            className="h-12 flex-col gap-0.5 px-1 text-xs"
            disabled={closed || order.items.length === 0}
            onClick={() => openDialog({ kind: 'discount', target: 'order' })}
            data-testid="pos-discount"
          >
            <Percent />
            {t('pos.actions.discount')}
          </Button>
          <Button
            variant="outline"
            className="h-12 flex-col gap-0.5 px-1 text-xs"
            disabled={closed || (!state.lines.length && !saved) || actions.busy}
            onClick={() => void run('hold')}
            data-testid="pos-hold"
          >
            <CirclePause />
            {t('pos.actions.hold')}
          </Button>
          <Button
            variant="outline"
            className="h-12 flex-col gap-0.5 px-1 text-xs"
            onClick={() => openDialog({ kind: 'recall' })}
            data-testid="pos-recall"
          >
            <History />
            {t('pos.actions.recall')}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="h-12 flex-col gap-0.5 px-1 text-xs"
                data-testid="pos-more"
              >
                <EllipsisVertical />
                {t('pos.actions.more')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem className="min-h-11" onSelect={newOrder}>
                <FilePlus2 />
                {t('pos.actions.newOrder')}
                <Kbd className="ms-auto">F3</Kbd>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-11"
                disabled={order.items.length === 0}
                onSelect={() => void run('bill')}
              >
                <ReceiptText />
                {t('pos.actions.printBill')}
                <Kbd className="ms-auto">F10</Kbd>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-11"
                disabled={!saved || lastRound == null}
                onSelect={() =>
                  saved &&
                  lastRound != null &&
                  print.open({ kind: 'kot', order: saved, round: lastRound })
                }
              >
                <Printer />
                {t('pos.actions.printKot')}
              </DropdownMenuItem>
              {saved && saved.type === 'dine_in' && saved.tableId && !closed && (
                <DropdownMenuItem
                  className="min-h-11"
                  onSelect={() =>
                    opsApi
                      .requestBill(saved.tableId!)
                      .then(() => toast.success(t('pos.toast.billRequested')))
                      .catch(() => toast.error(t('errors.generic')))
                  }
                >
                  <BellRing />
                  {t('pos.actions.requestBill')}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="min-h-11"
                onSelect={() => openDialog({ kind: 'shortcuts' })}
              >
                <Keyboard />
                {t('pos.actions.shortcuts')}
                <Kbd className="ms-auto">F1</Kbd>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="min-h-11 text-destructive focus:text-destructive"
                disabled={closed || (!saved && state.lines.length === 0)}
                onSelect={() => openDialog({ kind: 'cancel' })}
              >
                <XCircle />
                {t('pos.actions.cancelOrder')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className={cn('grid gap-2', canPay ? 'grid-cols-2' : 'grid-cols-1')}>
          <Button
            size="xl"
            variant="secondary"
            className="h-14 text-base"
            disabled={closed || (!hasUnsent && !state.lines.length) || actions.busy}
            loading={actions.save.isPending && actions.save.variables?.send === true}
            onClick={() => void run('send')}
            data-testid="pos-send"
          >
            <ChefHat />
            {t('pos.actions.send')}
          </Button>
          {canPay && (
            <Button
              size="xl"
              className="h-14 text-base"
              disabled={closed || order.items.length === 0 || order.totals.due <= 0 || actions.busy}
              onClick={() => void run('pay')}
              data-testid="pos-pay"
            >
              <CreditCard />
              {t('pos.actions.pay')} · {currency(order.totals.due)}
            </Button>
          )}
        </div>
      </div>
      {print.dialog}
    </section>
  )
}

function OrderLineRow({
  item,
  draft,
  readOnly,
  onSwipe,
  onQuantity,
}: {
  item: OrderItem
  draft: boolean
  readOnly: boolean
  onSwipe: () => void
  onQuantity: (q: number) => void
}) {
  const { state, dispatch, openDialog } = usePos()
  return (
    <OrderLine
      item={item}
      draft={draft}
      readOnly={readOnly}
      selected={state.selected === item.id}
      onSelect={() =>
        dispatch({ type: 'select', key: state.selected === item.id ? null : item.id })
      }
      onOpen={() => openDialog({ kind: 'line', key: item.id })}
      onQuantity={onQuantity}
      onSwipeAction={onSwipe}
    />
  )
}
