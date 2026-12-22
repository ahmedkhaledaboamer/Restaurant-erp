import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronRight, Receipt, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppDispatch } from '@/app/hooks'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { FoodImage } from '@/components/storefront/food-image'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { validateSelections } from '@/features/cart/lib/pricing'
import { type AddLinePayload, linesAdded, orderTypeChanged } from '@/features/cart/slice'
import { useMenu } from '@/features/customer-menu/api/use-menu'
import { itemAvailability } from '@/features/customer-menu/lib/availability'
import {
  type CustomerOrder,
  isTerminalStatus,
} from '@/features/order-tracking/schemas/order.schema'
import { useLocale } from '@/hooks/use-locale'
import { useMyOrders } from '../api/use-customer'

export function OrderHistoryPage() {
  const { t } = useTranslation()
  const orders = useMyOrders()

  if (orders.isPending)
    return (
      <div className="space-y-3" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 w-full rounded-2xl" />
        ))}
      </div>
    )
  if (orders.isError)
    return (
      <ErrorState
        error={orders.error}
        onRetry={() => void orders.refetch()}
        retrying={orders.isFetching}
      />
    )
  if (!orders.data.length)
    return (
      <EmptyState
        icon={Receipt}
        title={t('shop.history.emptyTitle')}
        description={t('shop.history.emptyDescription')}
        action={
          <Button asChild>
            <Link to="/menu">{t('shop.cart.browseMenu')}</Link>
          </Button>
        }
      />
    )

  return (
    <ul className="space-y-3">
      {orders.data.map((order) => (
        <OrderCard key={order.id} order={order} />
      ))}
    </ul>
  )
}

function OrderCard({ order }: { order: CustomerOrder }) {
  const { t } = useTranslation()
  const { localized, currency, dateTime } = useLocale()
  const reorder = useReorder()
  const done = isTerminalStatus(order.status)
  const names = order.lines.map((l) => `${l.quantity}× ${localized(l)}`)

  return (
    <li className="rounded-2xl border bg-card p-4 shadow-soft">
      <div className="flex items-start gap-3">
        <div className="flex -space-x-3 rtl:space-x-reverse">
          {order.lines.slice(0, 3).map((l) => (
            <FoodImage
              key={l.id}
              image={l.image}
              alt=""
              sizes="48px"
              className="size-12 rounded-xl ring-2 ring-card"
            />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{order.number}</p>
            <Badge
              variant={done ? (order.status === 'cancelled' ? 'destructive' : 'success') : 'brand'}
              dot
            >
              {t(`shop.status.${order.status}`)}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {dateTime(order.createdAt)} · {t(`shop.orderType.${order.orderType}`)}
          </p>
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{names.join(' · ')}</p>
        </div>
        <p className="shrink-0 font-semibold tabular-nums">{currency(order.totals.total)}</p>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button asChild variant="ghost" className="h-11 rounded-xl">
          <Link to="/order/$orderId" params={{ orderId: order.id }}>
            {done ? t('shop.history.details') : t('shop.history.track')}
            <ChevronRight className="rtl:rotate-180" aria-hidden />
          </Link>
        </Button>
        <Button
          variant="soft"
          className="h-11 rounded-xl"
          onClick={() => void reorder(order)}
          disabled={reorder.pending}
        >
          <RotateCcw aria-hidden />
          {t('shop.history.reorder')}
        </Button>
      </div>
    </li>
  )
}

/**
 * Puts a past order back in the cart: items that are gone, sold out, out of their time
 * window or whose choices changed are listed first, and the rest are added on confirmation.
 */
function useReorder() {
  const { t } = useTranslation()
  const { localized, pick } = useLocale()
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const menu = useMenu()

  const run = async (order: CustomerOrder) => {
    if (!menu.data) {
      toast.error(t('errors.loadFailedTitle'))
      return
    }
    const now = new Date()
    const categories = new Map(menu.data.categories.map((c) => [c.id, c]))
    const ok: AddLinePayload[] = []
    const missing: string[] = []
    for (const line of order.lines) {
      const item = menu.data.items.find((i) => i.id === line.itemId)
      const modifiers: Record<string, string[]> = {}
      for (const mod of line.modifiers) (modifiers[mod.groupId] ??= []).push(mod.optionId)
      if (
        !item ||
        itemAvailability(item, categories.get(item.categoryId), now).status !== 'available' ||
        validateSelections(item, line.sizeId, modifiers).length > 0
      ) {
        missing.push(localized(line))
        continue
      }
      ok.push({
        itemId: item.id,
        sizeId: line.sizeId,
        modifiers,
        quantity: line.quantity,
        note: line.note,
      })
    }

    if (!ok.length) {
      toast.error(t('shop.history.nothingAvailable'))
      return
    }
    if (missing.length) {
      const proceed = await confirm({
        title: t('shop.history.someUnavailableTitle'),
        description: t('shop.history.someUnavailable', { items: missing.join(pick(', ', '، ')) }),
        confirmLabel: t('shop.history.addRest'),
      })
      if (!proceed) return
    }
    if (order.orderType !== 'dineIn') dispatch(orderTypeChanged(order.orderType))
    dispatch(linesAdded(ok))
    toast.success(t('shop.history.added', { count: ok.reduce((n, l) => n + l.quantity, 0) }))
    void navigate({ to: '/cart' })
  }
  run.pending = menu.isPending
  return run
}
