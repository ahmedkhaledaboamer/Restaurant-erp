import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { AuditValue } from '../schemas/audit.schema'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T/

/** Renders one before/after value of an audit change. */
export function AuditValueView({
  value,
  formatDate,
  className,
}: {
  value: AuditValue | undefined
  formatDate: (iso: string) => string
  className?: string
}) {
  const { t } = useTranslation()
  if (value === null || value === undefined || value === '')
    return <span className={cn('text-muted-foreground', className)}>—</span>
  if (typeof value === 'boolean')
    return <span className={className}>{value ? t('common.yes') : t('common.no')}</span>
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className={cn('text-muted-foreground', className)}>—</span>
    return (
      <span className={cn(className, 'flex flex-wrap gap-1')}>
        {value.map((v) => (
          <span key={v} className="rounded border bg-background px-1.5 py-px text-xs">
            {v}
          </span>
        ))}
      </span>
    )
  }
  if (typeof value === 'string' && ISO_DATE.test(value))
    return <span className={className}>{formatDate(value)}</span>
  if (typeof value === 'string' && value.startsWith('data:image'))
    return <img src={value} alt="" className={cn('size-8 rounded-md object-cover', className)} />
  return <span className={cn('break-words', className)}>{String(value)}</span>
}

/** "lastLoginAt" → "Last login at" (fallback when no translation exists). */
export const humanizeField = (field: string) => {
  const spaced = field.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_.-]+/g, ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase()
}
