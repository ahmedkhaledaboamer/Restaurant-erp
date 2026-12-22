import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { setActiveBranch } from '@/app/ui-slice'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { DASHBOARD_RANGES } from '../lib/dashboard'

export type PeriodPatch = {
  range?: string
  from?: string
  to?: string
}

/**
 * Date range presets (+ custom dates), the global branch filter and an optional compare toggle —
 * shared by the dashboard, the reports and the end-of-day summary.
 */
export function PeriodFilters({
  mode = 'range',
  preset,
  period,
  today,
  onChange,
  branch = true,
  compare,
  children,
}: {
  /** 'range': presets + custom; 'day': one date; 'none': a snapshot as of today */
  mode?: 'range' | 'day' | 'none'
  preset: string
  period: { from: string; to: string }
  today: string
  onChange: (patch: PeriodPatch) => void
  /** Show the branch filter (false: the report always covers every branch) */
  branch?: boolean
  compare?: { value: boolean; onChange: (value: boolean) => void }
  /** Actions shown at the end of the bar */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const dispatch = useAppDispatch()
  const branchId = useAppSelector((s) => s.ui.activeBranchId)
  const branches = useBranchOptions()
  const multiBranch = (branches.data?.length ?? 0) > 1

  return (
    <Card className="mb-6 flex flex-wrap items-end gap-3 p-3">
      {mode === 'range' && (
        <div className="space-y-1">
          <Label htmlFor="period-range" className="text-xs text-muted-foreground">
            {t('dash.filters.range')}
          </Label>
          <Select
            value={preset}
            onValueChange={(v) =>
              onChange(
                v === 'custom'
                  ? { range: v, from: period.from, to: period.to }
                  : { range: v, from: undefined, to: undefined },
              )
            }
          >
            <SelectTrigger id="period-range" className="h-9 w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DASHBOARD_RANGES.map((r) => (
                <SelectItem key={r} value={r}>
                  {t(`dash.range.${r}`)}
                </SelectItem>
              ))}
              <SelectItem value="custom">{t('dash.range.custom')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      {mode === 'range' && preset === 'custom' && (
        <div className="flex items-center gap-2">
          <Input
            type="date"
            className="num h-9 w-40"
            aria-label={t('dash.filters.from')}
            value={period.from}
            max={today}
            onChange={(e) => e.target.value && onChange({ from: e.target.value })}
          />
          <span className="text-muted-foreground" aria-hidden>
            –
          </span>
          <Input
            type="date"
            className="num h-9 w-40"
            aria-label={t('dash.filters.to')}
            value={period.to}
            max={today}
            onChange={(e) => e.target.value && onChange({ to: e.target.value })}
          />
        </div>
      )}
      {mode === 'day' && (
        <div className="space-y-1">
          <Label htmlFor="period-day" className="text-xs text-muted-foreground">
            {t('dash.filters.day')}
          </Label>
          <Input
            id="period-day"
            type="date"
            className="num h-9 w-44"
            value={period.from}
            max={today}
            onChange={(e) => e.target.value && onChange({ from: e.target.value })}
          />
        </div>
      )}
      {branch && multiBranch && (
        <div className="space-y-1">
          <Label htmlFor="period-branch" className="text-xs text-muted-foreground">
            {t('dash.filters.branch')}
          </Label>
          <Select
            value={branchId ?? 'all'}
            onValueChange={(v) => dispatch(setActiveBranch(v === 'all' ? null : v))}
          >
            <SelectTrigger id="period-branch" className="h-9 w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('dash.filters.allBranches')}</SelectItem>
              {(branches.data ?? []).map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {f.localized(b)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {!branch && multiBranch && (
        <p className="self-center text-sm text-muted-foreground">
          {t('dash.filters.allBranchesFixed')}
        </p>
      )}
      {compare && (
        <div className="flex h-9 items-center gap-2">
          <Switch id="period-compare" checked={compare.value} onCheckedChange={compare.onChange} />
          <Label htmlFor="period-compare" className="font-normal">
            {t('dash.filters.compare')}
          </Label>
        </div>
      )}
      <div className="ms-auto flex flex-wrap items-center gap-2 self-center">
        <p className="text-sm text-muted-foreground">
          {mode === 'none'
            ? t('dash.filters.asOf', { date: f.date(today) })
            : period.from === period.to
              ? f.date(period.from)
              : `${f.date(period.from)} – ${f.date(period.to)}`}
        </p>
        {children}
      </div>
    </Card>
  )
}
