/** Small building blocks shared by the HR & CRM screens (Phase 5A). */
import type { SortingState } from '@tanstack/react-table'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TableQueryState } from '@/components/shared/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { useEmployeeOptions } from '../api/use-employees'
import type { EmployeeStatus } from '../schemas/employee.schema'

export const ALL = '__all__'

/** Local (non-URL) DataTable state, for tables embedded in tabs and profiles. */
export function useLocalTableState(defaultSort: SortingState = [], pageSize = 20) {
  return useState<TableQueryState>({ page: 1, pageSize, sorting: defaultSort, q: '', filters: {} })
}

export function useBranchNames() {
  const branches = useBranchOptions()
  const { localized } = useLocale()
  return useMemo(() => {
    const map = new Map((branches.data ?? []).map((b) => [b.id, localized(b)]))
    return {
      branches: (branches.data ?? []).filter((b) => b.status === 'active'),
      branchName: (id: string | null | undefined) => (id ? (map.get(id) ?? id) : ''),
    }
  }, [branches.data, localized])
}

export function BranchSelect({
  value,
  onChange,
  allowAll = true,
  className,
}: {
  value: string | null
  onChange: (value: string | null) => void
  allowAll?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  const { branches } = useBranchNames()
  const { localized } = useLocale()
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger className={cn('w-48', className)} aria-label={t('hr.common.branch')}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {allowAll && <SelectItem value={ALL}>{t('hr.common.allBranches')}</SelectItem>}
        {branches.map((b) => (
          <SelectItem key={b.id} value={b.id}>
            {localized(b)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function EmployeeSelect({
  value,
  onChange,
  branchId,
  placeholder,
  className,
  invalid,
  id,
}: {
  value: string | null
  onChange: (value: string) => void
  branchId?: string | null
  placeholder?: string
  className?: string
  invalid?: boolean
  id?: string
}) {
  const { t } = useTranslation()
  const options = useEmployeeOptions()
  const list = (options.data ?? []).filter((e) => !branchId || e.branchId === branchId)
  return (
    <Select value={value ?? ''} onValueChange={onChange}>
      <SelectTrigger
        id={id}
        className={cn('w-full', className)}
        aria-invalid={invalid || undefined}
        aria-label={t('hr.common.employee')}
      >
        <SelectValue placeholder={placeholder ?? t('hr.common.chooseEmployee')} />
      </SelectTrigger>
      <SelectContent>
        {list.map((e) => (
          <SelectItem key={e.id} value={e.id}>
            {e.name}{' '}
            <span className="text-muted-foreground">· {t(`hr.jobTitles.${e.jobTitle}`)}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** ‹ Month › switcher on "YYYY-MM" values. */
export function MonthSwitcher({
  value,
  onChange,
  max,
}: {
  value: string
  onChange: (value: string) => void
  max?: string
}) {
  const { t } = useTranslation()
  const { lang } = useLocale()
  const shift = (n: number) => {
    const [y, m] = value.split('-').map(Number) as [number, number]
    const d = new Date(Date.UTC(y, m - 1 + n, 1))
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
  }
  const label = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE' : 'en-AE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}-01T00:00:00Z`))
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon"
        aria-label={t('hr.common.previousMonth')}
        onClick={() => onChange(shift(-1))}
      >
        <ChevronLeft className="rtl:-scale-x-100" />
      </Button>
      <span className="min-w-36 text-center text-sm font-medium">{label}</span>
      <Button
        variant="outline"
        size="icon"
        aria-label={t('hr.common.nextMonth')}
        disabled={Boolean(max && shift(1) > max)}
        onClick={() => onChange(shift(1))}
      >
        <ChevronRight className="rtl:-scale-x-100" />
      </Button>
    </div>
  )
}

export function DateInput({
  value,
  onChange,
  label,
  className,
}: {
  value: string
  onChange: (value: string) => void
  label: string
  className?: string
}) {
  return (
    <Input
      type="date"
      value={value}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
      className={cn('w-40', className)}
    />
  )
}

const STATUS_VARIANT: Record<EmployeeStatus, 'success' | 'info' | 'warning' | 'muted'> = {
  active: 'success',
  onLeave: 'info',
  suspended: 'warning',
  terminated: 'muted',
}

export function EmployeeStatusBadge({ status }: { status: EmployeeStatus }) {
  const { t } = useTranslation()
  return (
    <Badge variant={STATUS_VARIANT[status]} dot>
      {t(`hr.employees.status.${status}`)}
    </Badge>
  )
}

/** Days-left badge for a document expiry (red ≤ 7, amber ≤ 30). */
export function ExpiryBadge({ days, type }: { days: number | null; type?: string | null }) {
  const { t } = useTranslation()
  if (days == null) return <span className="text-muted-foreground">—</span>
  const variant =
    days < 0 ? 'destructive' : days <= 7 ? 'destructive' : days <= 30 ? 'warning' : 'muted'
  return (
    <Badge variant={variant} className="whitespace-nowrap">
      {type ? `${t(`hr.documents.types.${type}`)} · ` : ''}
      {days < 0 ? t('hr.documents.expired') : t('hr.documents.daysLeft', { count: days })}
    </Badge>
  )
}

export function Initials({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary',
        className,
      )}
    >
      {initials}
    </span>
  )
}

/** Label/value rows for profile cards. */
export function InfoList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="divide-y text-sm">
      {items.map((item) => (
        <div key={item.label} className="flex items-start justify-between gap-4 py-2">
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="min-w-0 text-end font-medium">{item.value || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function BlockSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-2', className)} aria-busy>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  )
}

/** Minutes → "7h 30m" (localized units). */
export function useDuration() {
  const { t } = useTranslation()
  return (minutes: number) => {
    const h = Math.floor(Math.abs(minutes) / 60)
    const m = Math.abs(minutes) % 60
    return h ? t('hr.common.hoursMinutes', { h, m }) : t('hr.common.minutes', { m })
  }
}

/** "HH:mm" (Dubai) from an ISO time. */
export const dubaiTime = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Dubai',
      }).format(new Date(iso))
    : ''

/** Today's YYYY-MM-DD and YYYY-MM in Dubai. */
export const todayDubai = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date())
export const thisMonth = () => todayDubai().slice(0, 7)
