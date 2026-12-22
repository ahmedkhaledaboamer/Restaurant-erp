import {
  Bike,
  CloudOff,
  Globe,
  QrCode,
  ShoppingBag,
  Store,
  Utensils,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, type BadgeProps } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type {
  KitchenStatus,
  OpsPaymentMethod,
  OrderSource,
  PosOrderStatus,
  PosOrderType,
} from '../schemas/order.schema'

type Variant = NonNullable<BadgeProps['variant']>

export const ORDER_TYPE_ICON: Record<PosOrderType, LucideIcon> = {
  dine_in: Utensils,
  takeaway: ShoppingBag,
  delivery: Bike,
  online: Globe,
  aggregator: Store,
}

const STATUS_VARIANT: Record<PosOrderStatus, Variant> = {
  open: 'muted',
  sent_to_kitchen: 'info',
  partially_paid: 'warning',
  paid: 'success',
  cancelled: 'destructive',
}

const KITCHEN_VARIANT: Record<KitchenStatus, Variant> = {
  new: 'muted',
  preparing: 'warning',
  ready: 'success',
  served: 'brand',
  voided: 'destructive',
}

export function OrderStatusBadge({
  status,
  className,
}: {
  status: PosOrderStatus
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <Badge variant={STATUS_VARIANT[status]} dot className={className}>
      {t(`ops.status.${status}`)}
    </Badge>
  )
}

export function KitchenStatusBadge({
  status,
  className,
}: {
  status: KitchenStatus
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <Badge variant={KITCHEN_VARIANT[status]} className={className}>
      {t(`ops.kitchen.${status}`)}
    </Badge>
  )
}

export function OrderTypeLabel({
  type,
  source,
  className,
}: {
  type: PosOrderType
  source?: OrderSource
  className?: string
}) {
  const { t } = useTranslation()
  const Icon = source === 'qr' ? QrCode : ORDER_TYPE_ICON[type]
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      {type === 'aggregator' && source ? t(`ops.source.${source}`) : t(`ops.type.${type}`)}
    </span>
  )
}

export function PaymentMethodBadge({ method }: { method: OpsPaymentMethod | null }) {
  const { t } = useTranslation()
  if (!method) return <span className="text-muted-foreground">—</span>
  return <Badge variant="outline">{t(`ops.method.${method}`)}</Badge>
}

export function OfflineBadge({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <Badge variant="warning" className={className}>
      <CloudOff />
      {t('ops.offline.pendingBadge')}
    </Badge>
  )
}
