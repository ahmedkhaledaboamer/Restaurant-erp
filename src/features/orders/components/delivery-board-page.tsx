import {
  DndContext,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, Bike, GripVertical, Phone, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { useNow } from '@/hooks/use-now'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { opsApi } from '@/services/api'
import { useDeliveryOrders, useDrivers, useOpsMenu, useOrderMutation } from '../api/use-ops'
import { useOrderEvents } from '../api/use-order-events'
import type { OrderListRow } from '../schemas/ops.schema'
import { OrderTypeLabel } from './order-badges'
import { OrderDetailsSheet } from './order-details-sheet'

export const DELIVERY_STAGES = ['new', 'preparing', 'ready', 'out', 'delivered'] as const
export type DeliveryStage = (typeof DELIVERY_STAGES)[number]

/** Board column of a delivery order, from its kitchen and delivery progress. */
export function deliveryStage(order: OrderListRow): DeliveryStage {
  if (order.delivery?.status === 'delivered') return 'delivered'
  if (order.delivery?.status === 'out') return 'out'
  const live = order.items.filter((i) => i.kitchenStatus !== 'voided')
  if (
    live.length > 0 &&
    live.every((i) => i.kitchenStatus === 'ready' || i.kitchenStatus === 'served')
  )
    return 'ready'
  if (live.some((i) => i.kitchenStatus === 'preparing' || i.kitchenStatus === 'ready'))
    return 'preparing'
  return 'new'
}

const STAGE_TONE: Record<DeliveryStage, string> = {
  new: 'bg-info',
  preparing: 'bg-warning',
  ready: 'bg-success',
  out: 'bg-primary',
  delivered: 'bg-muted-foreground',
}

/** Delivery board: New → Preparing → Ready → Out → Delivered, drag a card or tap "next". */
export function DeliveryBoardPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('orders.delivery.title'))
  useOrderEvents()
  const orders = useDeliveryOrders()
  const canEdit = usePermission('orders.edit')
  const now = useNow(30_000).getTime()
  const [overrides, setOverrides] = useState<Record<string, DeliveryStage>>({})
  const [driverFor, setDriverFor] = useState<null | {
    order: OrderListRow
    then: 'assign' | 'out'
  }>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
  )

  const stage = useOrderMutation(
    (v: { order: OrderListRow; stage: DeliveryStage; driverId?: string | null }) =>
      opsApi.deliveryStage(v.order.id, v.stage, v.driverId),
  )
  const assign = useOrderMutation((v: { order: OrderListRow; driverId: string | null }) =>
    opsApi.assignDriver(v.order.id, v.driverId),
  )

  const move = (order: OrderListRow, to: DeliveryStage, driverId?: string | null) => {
    const from = overrides[order.id] ?? deliveryStage(order)
    if (from === to || !canEdit) return
    if (from === 'delivered') {
      toast.error(t('orders.delivery.alreadyDelivered'))
      return
    }
    if (to === 'out' && !driverId && !order.delivery?.driverId && order.type !== 'aggregator') {
      setDriverFor({ order, then: 'out' })
      return
    }
    setOverrides((o) => ({ ...o, [order.id]: to }))
    stage.mutate(
      { order, stage: to, driverId },
      {
        onSuccess: () =>
          toast.success(
            t('orders.delivery.moved', {
              number: order.number,
              stage: t(`orders.delivery.stage.${to}`),
            }),
          ),
        onSettled: () =>
          setOverrides((o) => {
            const next = { ...o }
            delete next[order.id]
            return next
          }),
      },
    )
  }

  const onDragEnd = (e: DragEndEvent) => {
    const order = orders.data?.find((o) => o.id === e.active.id)
    const to = e.over?.id as DeliveryStage | undefined
    if (order && to) move(order, to)
  }

  const columns = DELIVERY_STAGES.map((key) => {
    let list = (orders.data ?? []).filter((o) => (overrides[o.id] ?? deliveryStage(o)) === key)
    list =
      key === 'delivered'
        ? list.slice(0, 20)
        : [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    return { key, list }
  })

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <PageHeader
        title={t('orders.delivery.title')}
        description={t('orders.delivery.description')}
        leading={
          <Button asChild variant="ghost" size="icon" aria-label={t('common.back')}>
            <Link to="/orders">
              <ArrowLeft className="rtl:rotate-180" />
            </Link>
          </Button>
        }
      />
      {orders.isError && !orders.data ? (
        <ErrorState
          error={orders.error}
          onRetry={() => void orders.refetch()}
          retrying={orders.isFetching}
        />
      ) : (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div
            className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2"
            data-testid="delivery-board"
          >
            {columns.map(({ key, list }) => (
              <Column key={key} stage={key} count={list.length} loading={!orders.data}>
                {list.map((order) => (
                  <DeliveryCard
                    key={order.id}
                    order={order}
                    stage={key}
                    now={now}
                    draggable={canEdit && key !== 'delivered'}
                    onOpen={() => setOpenId(order.id)}
                    onNext={() => {
                      const next = DELIVERY_STAGES[DELIVERY_STAGES.indexOf(key) + 1]
                      if (next) move(order, next)
                    }}
                    onDriver={() => setDriverFor({ order, then: 'assign' })}
                  />
                ))}
              </Column>
            ))}
          </div>
        </DndContext>
      )}
      {driverFor && (
        <DriverDialog
          order={driverFor.order}
          onClose={() => setDriverFor(null)}
          onPick={(driverId) => {
            const { order, then } = driverFor
            setDriverFor(null)
            if (then === 'out') move(order, 'out', driverId)
            else
              assign.mutate(
                { order, driverId },
                {
                  onSuccess: () =>
                    toast.success(t('orders.delivery.assigned', { number: order.number })),
                },
              )
          }}
        />
      )}
      <OrderDetailsSheet orderId={openId} onClose={() => setOpenId(null)} />
    </div>
  )
}

function Column({
  stage,
  count,
  loading,
  children,
}: {
  stage: DeliveryStage
  count: number
  loading: boolean
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { isOver, setNodeRef } = useDroppable({ id: stage })
  return (
    <section
      ref={setNodeRef}
      className={cn(
        'flex w-72 shrink-0 snap-start flex-col rounded-2xl border bg-muted/40 transition',
        isOver && 'border-primary bg-primary/5 ring-2 ring-primary/30',
      )}
      aria-label={t(`orders.delivery.stage.${stage}`)}
      data-testid={`delivery-column-${stage}`}
    >
      <header className="flex items-center gap-2 px-3 py-3">
        <span className={cn('size-2.5 rounded-full', STAGE_TONE[stage])} />
        <h2 className="flex-1 text-sm font-semibold">{t(`orders.delivery.stage.${stage}`)}</h2>
        <Badge variant="secondary" className="tabular-nums">
          {count}
        </Badge>
      </header>
      <div className="flex min-h-40 flex-1 flex-col gap-2 px-2 pb-2">
        {loading
          ? Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-32 rounded-xl" />
            ))
          : children}
        {!loading && count === 0 && (
          <p className="grid flex-1 place-items-center rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            {t('orders.delivery.emptyColumn')}
          </p>
        )}
      </div>
    </section>
  )
}

function DeliveryCard({
  order,
  stage,
  now,
  draggable,
  onOpen,
  onNext,
  onDriver,
}: {
  order: OrderListRow
  stage: DeliveryStage
  now: number
  draggable: boolean
  onOpen: () => void
  onNext: () => void
  onDriver: () => void
}) {
  const { t } = useTranslation()
  const { currency, phone, localized } = useLocale()
  const menu = useOpsMenu()
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: order.id,
    disabled: !draggable,
  })
  const minutes = Math.max(0, Math.floor((now - new Date(order.createdAt).getTime()) / 60_000))
  const zone = menu.data?.zones.find((z) => z.id === order.address?.zoneId)
  const next = DELIVERY_STAGES[DELIVERY_STAGES.indexOf(stage) + 1]
  const paid = order.totals.due <= 0

  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={cn(
        'rounded-xl border bg-card shadow-sm transition-shadow',
        isDragging && 'z-10 opacity-90 shadow-xl ring-2 ring-primary',
      )}
      data-testid="delivery-card"
    >
      <div className="flex items-start gap-1 p-2">
        {draggable && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="grid h-12 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted-foreground hover:bg-muted active:cursor-grabbing"
            aria-label={t('orders.delivery.drag', { number: order.number })}
          >
            <GripVertical className="size-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 flex-1 rounded-lg p-1 text-start hover:bg-muted/60"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="font-bold tabular-nums">#{order.number}</span>
            <span
              className={cn(
                'text-xs tabular-nums',
                minutes > 45 && stage !== 'delivered'
                  ? 'font-semibold text-destructive'
                  : 'text-muted-foreground',
              )}
            >
              {t('tables.minutesShort', { count: minutes })}
            </span>
          </span>
          <OrderTypeLabel type={order.type} source={order.source} className="text-xs" />
          {order.customer && (
            <span className="mt-1 block truncate text-sm font-medium">{order.customer.name}</span>
          )}
          {order.customer?.phone && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground" dir="ltr">
              <Phone className="size-3" />
              {phone(order.customer.phone)}
            </span>
          )}
          {zone && (
            <span className="block truncate text-xs text-muted-foreground">{localized(zone)}</span>
          )}
          <span className="mt-1 flex items-center justify-between gap-2">
            <span className="font-semibold tabular-nums">{currency(order.totals.total)}</span>
            <Badge variant={paid ? 'success' : 'warning'}>
              {paid
                ? t('orders.delivery.paid')
                : t(
                    `orders.delivery.collect.${order.customerPayment === 'card' ? 'card' : 'cash'}`,
                  )}
            </Badge>
          </span>
        </button>
      </div>
      <div className="flex items-center gap-1 border-t p-1.5">
        <Button
          variant="ghost"
          size="sm"
          className="h-10 min-w-0 flex-1 justify-start"
          disabled={!draggable || order.type === 'aggregator'}
          onClick={onDriver}
        >
          {order.delivery?.driverName ? <Bike /> : <UserRound />}
          <span className="truncate">
            {order.type === 'aggregator'
              ? t('orders.delivery.aggregatorDriver', { source: t(`ops.source.${order.source}`) })
              : (order.delivery?.driverName ?? t('orders.delivery.assignDriver'))}
          </span>
        </Button>
        {draggable && next && (
          <Button
            size="sm"
            variant="soft"
            className="h-10"
            onClick={onNext}
            data-testid="delivery-next"
          >
            {t(`orders.delivery.next.${next}`)}
            <ArrowRight className="rtl:rotate-180" />
          </Button>
        )}
      </div>
    </article>
  )
}

function DriverDialog({
  order,
  onClose,
  onPick,
}: {
  order: OrderListRow
  onClose: () => void
  onPick: (driverId: string) => void
}) {
  const { t } = useTranslation()
  const drivers = useDrivers()
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('orders.delivery.driverTitle', { number: order.number })}</DialogTitle>
          <DialogDescription>{t('orders.delivery.driverDescription')}</DialogDescription>
        </DialogHeader>
        {drivers.isError && !drivers.data ? (
          <ErrorState
            compact
            error={drivers.error}
            onRetry={() => void drivers.refetch()}
            retrying={drivers.isFetching}
          />
        ) : !drivers.data ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : (
          <ul className="space-y-2">
            {drivers.data.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  disabled={d.status === 'offline'}
                  onClick={() => onPick(d.id)}
                  className={cn(
                    'flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 text-start transition hover:bg-muted disabled:opacity-40',
                    order.delivery?.driverId === d.id && 'border-primary bg-primary/5',
                  )}
                >
                  <Bike className="size-5 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{d.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {d.vehicle} · {t('orders.delivery.activeOrders', { count: d.activeOrders })}
                    </span>
                  </span>
                  <Badge
                    variant={
                      d.status === 'available'
                        ? 'success'
                        : d.status === 'onDelivery'
                          ? 'warning'
                          : 'muted'
                    }
                  >
                    {t(`orders.delivery.driverStatus.${d.status}`)}
                  </Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
