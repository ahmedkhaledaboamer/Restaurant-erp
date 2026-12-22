import {
  Ban,
  BadgePercent,
  CheckCheck,
  Download,
  DoorClosed,
  DoorOpen,
  HandCoins,
  KeyRound,
  LogIn,
  LogOut,
  type LucideIcon,
  PackageCheck,
  Pencil,
  Plus,
  RotateCcw,
  ScrollText,
  Send,
  SlidersHorizontal,
  ShieldAlert,
  Trash2,
  Upload,
  Wallet,
  XCircle,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, type BadgeProps } from '@/components/ui/badge'
import { MODULES } from '@/lib/modules'
import type { AuditAction, AuditModule } from '../schemas/audit.schema'

export const AUDIT_ACTION_STYLE: Record<
  AuditAction,
  { variant: BadgeProps['variant']; icon: LucideIcon }
> = {
  created: { variant: 'success', icon: Plus },
  updated: { variant: 'info', icon: Pencil },
  deleted: { variant: 'destructive', icon: Trash2 },
  voided: { variant: 'warning', icon: XCircle },
  refunded: { variant: 'warning', icon: RotateCcw },
  approved: { variant: 'brand', icon: CheckCheck },
  login: { variant: 'muted', icon: LogIn },
  logout: { variant: 'muted', icon: LogOut },
  loginFailed: { variant: 'destructive', icon: ShieldAlert },
  exported: { variant: 'muted', icon: Download },
  discounted: { variant: 'gold', icon: BadgePercent },
  cancelled: { variant: 'destructive', icon: Ban },
  opened: { variant: 'success', icon: DoorOpen },
  closed: { variant: 'info', icon: DoorClosed },
  cashIn: { variant: 'success', icon: Wallet },
  cashOut: { variant: 'warning', icon: HandCoins },
  adjusted: { variant: 'warning', icon: SlidersHorizontal },
  received: { variant: 'success', icon: PackageCheck },
  sent: { variant: 'info', icon: Send },
  imported: { variant: 'info', icon: Upload },
}

export function AuditActionBadge({ action }: { action: AuditAction }) {
  const { t } = useTranslation()
  const { variant, icon: Icon } = AUDIT_ACTION_STYLE[action]
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {t(`audit.actions.${action}`)}
    </Badge>
  )
}

export const moduleIcon = (module: AuditModule): LucideIcon =>
  module === 'auth' ? KeyRound : (MODULES.find((m) => m.key === module)?.icon ?? ScrollText)

export function AuditModuleLabel({ module }: { module: AuditModule }) {
  const { t } = useTranslation()
  const Icon = moduleIcon(module)
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      {t(`nav.${module}`)}
    </span>
  )
}
