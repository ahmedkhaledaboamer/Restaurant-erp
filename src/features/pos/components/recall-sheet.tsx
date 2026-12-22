import { CirclePause, ClipboardList } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useActiveOrders } from '@/features/orders/api/use-ops'
import {
  OfflineBadge,
  OrderStatusBadge,
  OrderTypeLabel,
} from '@/features/orders/components/order-badges'
import { useOfflineQueue } from '@/features/orders/lib/offline-queue'
import type { OrderListRow } from '@/features/orders/schemas/ops.schema'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'

/** Recall held orders, or jump to any open order of the branch. */
export function RecallSheet({
  onPick,
  onClose,
}: {
  onPick: (orderId: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { currency, relative } = useLocale()
  const active = useActiveOrders()
  const queue = useOfflineQueue()
  const [tab, setTab] = useState<'held' | 'open'>('held')

  const orders = useMemo(() => {
    const list: OrderListRow[] = [...(active.data ?? [])]
    for (const action of queue)
      if (action.kind === 'createOrder' && !list.some((o) => o.id === action.orderId))
        list.unshift(action.preview)
    return list
  }, [active.data, queue])
  const pendingIds = new Set(queue.map((a) => a.orderId))
  const held = orders.filter((o) => o.heldAt)
  const open = orders.filter((o) => !o.heldAt)
  const shown = tab === 'held' ? held : open

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="end" className="sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t('pos.recall.title')}</SheetTitle>
          <SheetDescription>{t('pos.recall.description')}</SheetDescription>
        </SheetHeader>
        <div className="grid grid-cols-2 gap-2 border-b px-6 py-3" role="tablist">
          {(['held', 'open'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn(
                'h-11 rounded-xl border text-sm font-semibold',
                tab === k ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
              )}
            >
              {t(`pos.recall.${k}`, { count: (k === 'held' ? held : open).length })}
            </button>
          ))}
        </div>
        <SheetBody className="px-3">
          {active.isError && !active.data ? (
            <ErrorState error={active.error} onRetry={() => active.refetch()} compact />
          ) : active.isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <EmptyState
              icon={tab === 'held' ? CirclePause : ClipboardList}
              title={t(tab === 'held' ? 'pos.recall.emptyHeld' : 'pos.recall.emptyOpen')}
              compact
            />
          ) : (
            <ul className="space-y-2">
              {shown.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onPick(o.id)
                      onClose()
                    }}
                    className="flex min-h-16 w-full items-center gap-3 rounded-xl border bg-card px-3 py-2 text-start transition hover:bg-accent"
                    data-testid="recall-order"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        #{o.number}
                        <OrderTypeLabel
                          type={o.type}
                          source={o.source}
                          className="text-sm font-normal"
                        />
                        {o.tableNumber != null && (
                          <span className="text-sm font-normal text-muted-foreground">
                            {t('pos.panel.tableShort', { table: o.tableNumber })}
                          </span>
                        )}
                      </p>
                      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {relative(o.heldAt ?? o.createdAt)} ·{' '}
                        {t('pos.recall.items', { count: o.itemsCount })}
                        {o.customer?.name ? ` · ${o.customer.name}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-semibold tabular-nums">
                        {currency(o.totals.due || o.totals.total)}
                      </span>
                      {pendingIds.has(o.id) ? (
                        <OfflineBadge />
                      ) : (
                        <OrderStatusBadge status={o.status} />
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
