import { useNavigate } from '@tanstack/react-router'
import {
  ArrowRightLeft,
  BellRing,
  Combine,
  CreditCard,
  HandPlatter,
  Hand,
  Plus,
  Receipt,
  Sparkles,
  Split,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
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
import { useOrder, useWaiterInbox } from '@/features/orders/api/use-ops'
import { KitchenStatusBadge } from '@/features/orders/components/order-badges'
import { useLocale } from '@/hooks/use-locale'
import { useNow } from '@/hooks/use-now'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { useInboxActions, useTableActions } from '../api/use-tables'
import { minutesSince, TABLE_STATUS_STYLE } from '../lib/table-status'
import type { TableView } from '../schemas/table.schema'
import { MergeTablesDialog, MoveTableDialog, SplitTableDialog } from './table-dialogs'

/** A table's details and everything you can do with it (open/start order, bill, move, merge, split, clean). */
export function TableSheet({
  table,
  onClose,
  from,
}: {
  table: TableView
  onClose: () => void
  /** Waiter mode returns to /waiter after taking the order */
  from?: 'waiter'
}) {
  const { t } = useTranslation()
  const { currency, localized, time } = useLocale()
  const navigate = useNavigate()
  const now = useNow(30_000).getTime()
  const actions = useTableActions()
  const inboxActions = useInboxActions()
  const inbox = useWaiterInbox()
  const canTransfer = usePermission('tables.transfer')
  const canPay = usePermission('pos.pay')
  const canOrder = usePermission('pos.create')
  const order = useOrder(table.orderIds[0])
  const [dialog, setDialog] = useState<null | 'move' | 'merge' | 'split'>(null)
  const style = TABLE_STATUS_STYLE[table.status]
  const seated = table.orderIds.length > 0
  const ready = (inbox.data ?? []).filter((n) => n.kind === 'ready' && n.tableId === table.id)

  const goPos = (search: { orderId?: string; tableId?: string }) => {
    onClose()
    void navigate({ to: '/pos', search: { ...search, from } })
  }

  return (
    <>
      <Sheet open onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="end" className="sm:max-w-md" data-testid="table-sheet">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              {t('tables.table', { number: table.number })}
              <Badge variant="outline" className={cn('gap-1.5', style.text)}>
                <span className={cn('size-2 rounded-full', style.dot)} />
                {t(`tables.status.${table.status}`)}
              </Badge>
            </SheetTitle>
            <SheetDescription>
              {t('tables.seats', { count: table.seats })}
              {table.mergedTableNumbers.length > 0 &&
                ` · ${t('tables.mergedWith', { tables: table.mergedTableNumbers.join(', ') })}`}
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="space-y-4">
            {table.call && (
              <div className="flex items-center gap-3 rounded-xl border border-info/40 bg-info/10 p-3">
                {table.call.type === 'bill' ? (
                  <Receipt className="size-5 text-info" />
                ) : (
                  <Hand className="size-5 text-info" />
                )}
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold">{t(`tables.call.${table.call.type}`)}</p>
                  <p className="text-muted-foreground">{time(table.call.at)}</p>
                </div>
                <Button
                  size="lg"
                  variant="outline"
                  loading={inboxActions.done.isPending}
                  onClick={() =>
                    inboxActions.done.mutate(table.call!.id, {
                      onSuccess: () => toast.success(t('tables.toast.callDone')),
                    })
                  }
                >
                  {t('tables.actions.acknowledge')}
                </Button>
              </div>
            )}
            {seated && (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-muted/50 p-3">
                  <dt className="text-xs text-muted-foreground">{t('tables.guests')}</dt>
                  <dd className="flex items-center gap-1.5 text-lg font-semibold">
                    <Users className="size-4" />
                    {table.guests}
                  </dd>
                </div>
                <div className="rounded-xl bg-muted/50 p-3">
                  <dt className="text-xs text-muted-foreground">{t('tables.elapsed')}</dt>
                  <dd className="text-lg font-semibold tabular-nums">
                    {t('tables.minutes', { count: minutesSince(table.openedAt, now) })}
                  </dd>
                </div>
                <div className="rounded-xl bg-muted/50 p-3">
                  <dt className="text-xs text-muted-foreground">{t('tables.waiter')}</dt>
                  <dd className="truncate font-semibold">{table.waiter?.name ?? '—'}</dd>
                </div>
                <div className="rounded-xl bg-muted/50 p-3">
                  <dt className="text-xs text-muted-foreground">{t('tables.bill')}</dt>
                  <dd className="text-lg font-semibold tabular-nums">
                    {currency(table.billAmount)}
                  </dd>
                </div>
              </dl>
            )}
            {table.reservation && !seated && (
              <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
                <p className="font-semibold">
                  {t('tables.reservedFor', { name: table.reservation.name })}
                </p>
                <p className="text-muted-foreground">
                  {time(table.reservation.at)} ·{' '}
                  {t('tables.guestsCount', { count: table.reservation.guests })}
                </p>
              </div>
            )}
            {order.data && (
              <div>
                <p className="mb-2 text-sm font-semibold">
                  {t('tables.orderNumber', { number: order.data.number })}
                </p>
                <ul className="space-y-1.5 text-sm">
                  {order.data.items
                    .filter((i) => i.kitchenStatus !== 'voided')
                    .map((i) => (
                      <li key={i.id} className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate">
                          {i.quantity}× {localized(i)}
                        </span>
                        {i.round > 0 ? (
                          <KitchenStatusBadge status={i.kitchenStatus} />
                        ) : (
                          <Badge variant="info">{t('pos.line.new')}</Badge>
                        )}
                      </li>
                    ))}
                </ul>
              </div>
            )}
            {ready.map((n) => {
              const round = Number(n.id.split('~')[2])
              return (
                <div
                  key={n.id}
                  className="flex items-center gap-3 rounded-xl border border-success/40 bg-success/10 p-3 text-sm"
                >
                  <HandPlatter className="size-5 text-success" />
                  <span className="min-w-0 flex-1">
                    {t('tables.readyToServe', {
                      count: n.items.reduce((s, i) => s + i.quantity, 0),
                    })}
                  </span>
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => inboxActions.served.mutate({ orderId: n.orderId!, round })}
                  >
                    {t('tables.actions.served')}
                  </Button>
                </div>
              )
            })}
          </SheetBody>
          <SheetFooter className="grid grid-cols-2 gap-2 sm:flex-none">
            {table.status === 'needsCleaning' && (
              <Button
                size="xl"
                className="col-span-2"
                loading={actions.clean.isPending}
                onClick={() =>
                  actions.clean.mutate(table.id, {
                    onSuccess: () => {
                      toast.success(t('tables.toast.cleaned', { number: table.number }))
                      onClose()
                    },
                  })
                }
                data-testid="table-clean"
              >
                <Sparkles />
                {t('tables.actions.clean')}
              </Button>
            )}
            {!seated && table.status !== 'needsCleaning' && canOrder && (
              <Button
                size="xl"
                className="col-span-2"
                onClick={() => goPos({ tableId: table.id })}
                data-testid="table-start"
              >
                <Plus />
                {t('tables.actions.start')}
              </Button>
            )}
            {seated && (
              <>
                {canOrder && (
                  <Button
                    size="xl"
                    className="col-span-2"
                    onClick={() => goPos({ orderId: table.orderIds[0] })}
                    data-testid="table-open"
                  >
                    <Plus />
                    {t('tables.actions.open')}
                  </Button>
                )}
                {table.status !== 'billRequested' ? (
                  <Button
                    variant="outline"
                    size="xl"
                    loading={actions.requestBill.isPending}
                    onClick={() =>
                      actions.requestBill.mutate(table.id, {
                        onSuccess: () =>
                          toast.success(t('tables.toast.billRequested', { number: table.number })),
                      })
                    }
                  >
                    <BellRing />
                    {t('tables.actions.requestBill')}
                  </Button>
                ) : canPay ? (
                  <Button
                    variant="outline"
                    size="xl"
                    onClick={() => goPos({ orderId: table.orderIds[0] })}
                  >
                    <CreditCard />
                    {t('tables.actions.pay')}
                  </Button>
                ) : (
                  <span />
                )}
                {canTransfer && (
                  <>
                    <Button
                      variant="outline"
                      size="xl"
                      onClick={() => setDialog('move')}
                      data-testid="table-move"
                    >
                      <ArrowRightLeft />
                      {t('tables.actions.move')}
                    </Button>
                    <Button variant="outline" size="xl" onClick={() => setDialog('merge')}>
                      <Combine />
                      {t('tables.actions.merge')}
                    </Button>
                    <Button variant="outline" size="xl" onClick={() => setDialog('split')}>
                      <Split />
                      {t('tables.actions.split')}
                    </Button>
                  </>
                )}
              </>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>
      {dialog === 'move' && (
        <MoveTableDialog table={table} onClose={() => setDialog(null)} onDone={onClose} />
      )}
      {dialog === 'merge' && (
        <MergeTablesDialog table={table} onClose={() => setDialog(null)} onDone={onClose} />
      )}
      {dialog === 'split' && order.data && (
        <SplitTableDialog
          table={table}
          order={order.data}
          onClose={() => setDialog(null)}
          onDone={onClose}
        />
      )}
    </>
  )
}
