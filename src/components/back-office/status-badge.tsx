import {
  Ban,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  Clock,
  FileEdit,
  type LucideIcon,
  PackageCheck,
  PackageOpen,
  Send,
  TrendingDown,
  XCircle,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, type BadgeProps } from '@/components/ui/badge'

type Variant = NonNullable<BadgeProps['variant']>
type Style = { variant: Variant; icon: LucideIcon }

/** Status vocabularies of the back office: each status has a tone AND an icon (never color alone). */
const STYLES = {
  stock: {
    ok: { variant: 'success', icon: CheckCircle2 },
    low: { variant: 'warning', icon: TrendingDown },
    out: { variant: 'destructive', icon: XCircle },
    expiring: { variant: 'info', icon: CalendarClock },
  },
  po: {
    draft: { variant: 'muted', icon: FileEdit },
    pendingApproval: { variant: 'warning', icon: Clock },
    sent: { variant: 'info', icon: Send },
    partiallyReceived: { variant: 'brand', icon: PackageOpen },
    received: { variant: 'success', icon: PackageCheck },
    cancelled: { variant: 'outline', icon: Ban },
  },
  invoice: {
    unpaid: { variant: 'info', icon: CircleDashed },
    partiallyPaid: { variant: 'warning', icon: Clock },
    paid: { variant: 'success', icon: CheckCircle2 },
    overdue: { variant: 'destructive', icon: XCircle },
  },
  count: {
    inProgress: { variant: 'info', icon: CircleDashed },
    submitted: { variant: 'warning', icon: Clock },
    approved: { variant: 'success', icon: CheckCircle2 },
    cancelled: { variant: 'outline', icon: Ban },
  },
  transfer: {
    draft: { variant: 'muted', icon: FileEdit },
    sent: { variant: 'info', icon: Send },
    received: { variant: 'success', icon: PackageCheck },
    cancelled: { variant: 'outline', icon: Ban },
  },
  deal: {
    active: { variant: 'success', icon: CheckCircle2 },
    scheduled: { variant: 'info', icon: CalendarClock },
    expired: { variant: 'muted', icon: Clock },
    inactive: { variant: 'outline', icon: Ban },
  },
} satisfies Record<string, Record<string, Style>>

export type StatusDomain = keyof typeof STYLES

export function StatusBadge<D extends StatusDomain>({
  domain,
  status,
  className,
}: {
  domain: D
  status: keyof (typeof STYLES)[D] & string
  className?: string
}) {
  const { t } = useTranslation()
  const style = (STYLES[domain] as Record<string, Style>)[status]
  if (!style) return null
  const Icon = style.icon
  return (
    <Badge variant={style.variant} className={className}>
      <Icon aria-hidden />
      {t(`bo.status.${domain}.${status}`)}
    </Badge>
  )
}
