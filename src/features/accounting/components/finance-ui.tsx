import { TZDate } from '@date-fns/tz'
import {
  endOfMonth,
  endOfQuarter,
  format,
  startOfMonth,
  startOfQuarter,
  startOfYear,
  subDays,
  subMonths,
  subQuarters,
} from 'date-fns'
import {
  ArrowLeftRight,
  BookOpenText,
  FileSpreadsheet,
  Landmark,
  ListTree,
  Percent,
  Truck,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppSelector } from '@/app/hooks'
import { ModuleTabs } from '@/components/back-office/module-tabs'
import { type ExportColumn, exportCsv } from '@/components/shared/data-table/export'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { APP_TIMEZONE } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { CompareTo, JournalSource } from '../schemas/accounting.schema'

/** The branch chosen in the top bar (null = all branches the user can see). */
export function useActiveBranch(): string | null {
  return useAppSelector((s) => s.ui.activeBranchId) ?? null
}

/* ─── Periods ───────────────────────────────────────────────────────────── */

export interface Period {
  from: string
  to: string
}

export const PERIOD_PRESETS = [
  'thisMonth',
  'lastMonth',
  'last30',
  'last90',
  'thisQuarter',
  'lastQuarter',
  'ytd',
] as const
export type PeriodPreset = (typeof PERIOD_PRESETS)[number]

const day = (d: Date) => format(d, 'yyyy-MM-dd')

export const todayIso = () => day(new TZDate(Date.now(), APP_TIMEZONE))

/** Presets on the Asia/Dubai calendar. */
export function periodPreset(key: PeriodPreset): Period {
  const now = new TZDate(Date.now(), APP_TIMEZONE)
  switch (key) {
    case 'thisMonth':
      return { from: day(startOfMonth(now)), to: day(now) }
    case 'lastMonth': {
      const prev = subMonths(now, 1)
      return { from: day(startOfMonth(prev)), to: day(endOfMonth(prev)) }
    }
    case 'last30':
      return { from: day(subDays(now, 29)), to: day(now) }
    case 'last90':
      return { from: day(subDays(now, 89)), to: day(now) }
    case 'thisQuarter':
      return { from: day(startOfQuarter(now)), to: day(now) }
    case 'lastQuarter': {
      const prev = subQuarters(now, 1)
      return { from: day(startOfQuarter(prev)), to: day(endOfQuarter(prev)) }
    }
    case 'ytd':
      return { from: day(startOfYear(now)), to: day(now) }
  }
}

const matchPeriod = (p: Period) =>
  PERIOD_PRESETS.find((k) => {
    const r = periodPreset(k)
    return r.from === p.from && r.to === p.to
  }) ?? 'custom'

/** Preset menu plus from / to dates. */
export function PeriodControl({
  value,
  onChange,
  className,
}: {
  value: Period
  onChange: (next: Period) => void
  className?: string
}) {
  const { t } = useTranslation()
  const preset = matchPeriod(value)
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Select
        value={preset}
        onValueChange={(v) => v !== 'custom' && onChange(periodPreset(v as PeriodPreset))}
      >
        <SelectTrigger className="h-9 w-40" aria-label={t('fin.period.label')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PERIOD_PRESETS.map((k) => (
            <SelectItem key={k} value={k}>
              {t(`fin.period.${k}`)}
            </SelectItem>
          ))}
          <SelectItem value="custom">{t('fin.period.custom')}</SelectItem>
        </SelectContent>
      </Select>
      <Input
        type="date"
        className="num h-9 w-40"
        aria-label={t('fin.period.from')}
        value={value.from}
        max={value.to}
        onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })}
      />
      <span className="text-muted-foreground" aria-hidden>
        –
      </span>
      <Input
        type="date"
        className="num h-9 w-40"
        aria-label={t('fin.period.to')}
        value={value.to}
        min={value.from}
        onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })}
      />
    </div>
  )
}

export function CompareSelect({
  value,
  onChange,
}: {
  value: CompareTo
  onChange: (v: CompareTo) => void
}) {
  const { t } = useTranslation()
  return (
    <Select value={value} onValueChange={(v) => onChange(v as CompareTo)}>
      <SelectTrigger className="h-9 w-48" aria-label={t('fin.compare.label')}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">{t('fin.compare.none')}</SelectItem>
        <SelectItem value="previous">{t('fin.compare.previous')}</SelectItem>
        <SelectItem value="lastYear">{t('fin.compare.lastYear')}</SelectItem>
      </SelectContent>
    </Select>
  )
}

/* ─── Navigation ────────────────────────────────────────────────────────── */

export type AccountingTab =
  'accounts' | 'journal' | 'cashBank' | 'settlements' | 'statements' | 'vat'

export function AccountingTabs({ active }: { active: AccountingTab }) {
  const { t } = useTranslation()
  return (
    <ModuleTabs
      active={active}
      label={t('nav.accounting')}
      tabs={[
        { key: 'accounts', to: '/accounting', label: t('fin.tabs.accounts'), icon: ListTree },
        {
          key: 'journal',
          to: '/accounting/journal',
          label: t('fin.tabs.journal'),
          icon: BookOpenText,
        },
        {
          key: 'cashBank',
          to: '/accounting/cash-bank',
          label: t('fin.tabs.cashBank'),
          icon: Landmark,
        },
        {
          key: 'settlements',
          to: '/accounting/settlements',
          label: t('fin.tabs.settlements'),
          icon: Truck,
        },
        {
          key: 'statements',
          to: '/accounting/statements',
          label: t('fin.tabs.statements'),
          icon: FileSpreadsheet,
        },
        { key: 'vat', to: '/accounting/vat', label: t('fin.tabs.vat'), icon: Percent },
      ]}
    />
  )
}

/* ─── Small pieces ──────────────────────────────────────────────────────── */

const SOURCE_TONE: Partial<Record<JournalSource, string>> = {
  manual: 'border-primary/40 bg-primary/5 text-primary',
  reversal: 'border-destructive/40 bg-destructive/5 text-destructive',
  opening: 'border-muted-foreground/30',
  payrollEstimate: 'border-dashed border-warning/60 bg-warning/5 text-warning',
}

export function SourceBadge({ source }: { source: JournalSource }) {
  const { t } = useTranslation()
  return (
    <Badge variant="outline" className={cn('whitespace-nowrap font-normal', SOURCE_TONE[source])}>
      {source === 'transfer' && <ArrowLeftRight className="size-3" aria-hidden />}
      {t(`fin.source.${source}`)}
    </Badge>
  )
}

/** Debit / credit amount cell: blank when zero. */
export function Amount({
  value,
  format: fmt,
  className,
}: {
  value: number
  format: (n: number) => string
  className?: string
}) {
  return (
    <span className={cn('num whitespace-nowrap', value < 0 && 'text-destructive', className)}>
      {value === 0 ? '' : fmt(value)}
    </span>
  )
}

/** Downloads plain rows as CSV (statements, return boxes). */
export function downloadRows(fileName: string, head: string[], rows: (string | number)[][]) {
  const columns: ExportColumn<(string | number)[]>[] = head.map((label, i) => ({
    id: String(i),
    label,
    value: (row) => row[i],
  }))
  exportCsv(rows, columns, fileName)
}
