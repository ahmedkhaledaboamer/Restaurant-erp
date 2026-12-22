import { AlertTriangle, type LucideIcon, RefreshCw, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'

/** Concentric-ring illustration around an icon. */
export function IconIllustration({
  icon: Icon,
  tone = 'brand',
  className,
}: {
  icon: LucideIcon
  tone?: 'brand' | 'destructive' | 'muted'
  className?: string
}) {
  const toneClass = {
    brand: 'text-primary bg-primary/10 ring-primary/10',
    destructive: 'text-destructive bg-destructive/10 ring-destructive/10',
    muted: 'text-muted-foreground bg-muted ring-border',
  }[tone]
  return (
    <div className={cn('relative grid place-items-center', className)} aria-hidden>
      <div className="absolute size-28 rounded-full border border-dashed border-border/80" />
      <div className="absolute size-20 rounded-full bg-gradient-to-b from-muted/80 to-transparent" />
      <div className={cn('relative grid size-14 place-items-center rounded-2xl ring-8', toneClass)}>
        <Icon className="size-6" strokeWidth={1.75} />
      </div>
    </div>
  )
}

interface EmptyStateProps {
  icon?: LucideIcon
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
  compact?: boolean
}

export function EmptyState({
  icon = SearchX,
  title,
  description,
  action,
  className,
  compact,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex animate-fade-in-up flex-col items-center justify-center px-6 text-center',
        compact ? 'gap-3 py-10' : 'gap-4 py-16',
        className,
      )}
    >
      <IconIllustration icon={icon} className={compact ? 'mb-2 size-24' : 'mb-4 size-28'} />
      <div className="max-w-sm space-y-1.5">
        <h3 className="text-base font-semibold">{title}</h3>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">{action}</div>
      )}
    </div>
  )
}

interface ErrorStateProps {
  error?: unknown
  title?: ReactNode
  onRetry?: () => void
  retrying?: boolean
  className?: string
  compact?: boolean
}

export function ErrorState({
  error,
  title,
  onRetry,
  retrying,
  className,
  compact,
}: ErrorStateProps) {
  const { t } = useTranslation()
  return (
    <div
      role="alert"
      className={cn(
        'flex animate-fade-in-up flex-col items-center justify-center px-6 text-center',
        compact ? 'gap-3 py-10' : 'gap-4 py-16',
        className,
      )}
    >
      <IconIllustration
        icon={AlertTriangle}
        tone="destructive"
        className={compact ? 'mb-2 size-24' : 'mb-4 size-28'}
      />
      <div className="max-w-sm space-y-1.5">
        <h3 className="text-base font-semibold">{title ?? t('errors.loadFailedTitle')}</h3>
        <p className="text-sm text-muted-foreground">
          {error ? getErrorMessage(error) : t('errors.loadFailedDescription')}
        </p>
      </div>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} loading={retrying}>
          {!retrying && <RefreshCw />}
          {t('common.retry')}
        </Button>
      )}
    </div>
  )
}
