import { ArrowDownRight, ArrowUpRight, type LucideIcon, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'

interface StatCardProps {
  /** Sentence case, no trailing colon */
  label: ReactNode
  value: ReactNode
  icon?: LucideIcon
  /** Signed % change vs `deltaLabel` period */
  delta?: number
  deltaLabel?: ReactNode
  /** Whether an increase is good (green) or bad (red) */
  upIsGood?: boolean
  footer?: ReactNode
  loading?: boolean
  className?: string
}

/**
 * KPI tile: label · value · delta (arrow icon + signed % — never color alone).
 * Big values use proportional figures; the delta is a small inline readout.
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  delta,
  deltaLabel,
  upIsGood = true,
  footer,
  loading,
  className,
}: StatCardProps) {
  const { t } = useTranslation()

  if (loading) {
    return (
      <Card className={cn('p-5', className)}>
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="size-9 rounded-lg" />
        </div>
        <Skeleton className="mt-4 h-8 w-32" />
        <Skeleton className="mt-3 h-4 w-40" />
      </Card>
    )
  }

  const direction = delta == null ? null : delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'
  const good = direction === 'flat' ? null : (direction === 'up') === upIsGood
  const DeltaIcon =
    direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus

  return (
    <Card
      className={cn(
        'group relative overflow-hidden p-5 transition-shadow hover:shadow-elevated',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        {Icon && (
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary transition-transform group-hover:scale-105">
            <Icon className="size-[18px]" strokeWidth={2} />
          </div>
        )}
      </div>
      <div className="mt-2 text-[28px] font-semibold leading-tight tracking-tight">{value}</div>
      {(direction || footer) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {direction && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold',
                good === true && 'bg-success/10 text-success',
                good === false && 'bg-destructive/10 text-destructive',
                good === null && 'bg-muted text-muted-foreground',
              )}
            >
              <DeltaIcon className="size-3.5 rtl:-scale-x-100" aria-hidden />
              <span className="sr-only">
                {direction === 'up'
                  ? t('dashboard.increase')
                  : direction === 'down'
                    ? t('dashboard.decrease')
                    : ''}
              </span>
              <span dir="ltr">
                {delta! > 0 ? '+' : ''}
                {formatPercent(delta!)}
              </span>
            </span>
          )}
          {deltaLabel && <span className="text-muted-foreground">{deltaLabel}</span>}
          {footer}
        </div>
      )}
    </Card>
  )
}
