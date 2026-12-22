import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import type { CellValue, ColumnKind } from '../lib/report-engine'
import type { ReportCtx, ValueFormat } from '../lib/registry'

export interface ReportFormatter extends ReportCtx {
  /** Display text for a cell or figure ("—" when empty) */
  format: (kind: ColumnKind | ValueFormat, value: CellValue) => string
  branchIds: string[]
}

/** Translation, number/date formatting and branch names shared by every report screen. */
export function useReportCtx(): ReportFormatter {
  const { t, i18n } = useTranslation()
  const f = useBoFormat()
  const branches = useBranchOptions()
  const lang = i18n.language === 'ar' ? 'ar-AE' : 'en-AE'

  return useMemo(() => {
    const names = new Map((branches.data ?? []).map((b) => [b.id, f.localized(b)]))
    const dayFmt = new Intl.DateTimeFormat(lang, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    })
    const monthFmt = new Intl.DateTimeFormat(lang, {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
    const weekdayFmt = new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' })
    const utc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`)

    const format = (kind: ColumnKind | ValueFormat, v: CellValue): string => {
      if (v === null || v === '') return '—'
      if (typeof v === 'string') {
        if (kind === 'date') return f.date(v)
        if (kind === 'dateTime') return f.dateTime(v)
        if (kind === 'month') return monthFmt.format(utc(`${v}-01`))
        return v
      }
      switch (kind) {
        case 'money':
          return f.money(v)
        case 'int':
          return f.num(v, 0)
        case 'pct':
          return f.pct(v)
        case 'minutes':
          return t('dash.minutes', { value: f.num(v, 1) })
        case 'hours':
          return t('rep.hoursValue', { value: f.num(v, 1) })
        case 'rating':
          return `${f.num(v, 1)} ★`
        default:
          return f.num(v, 2)
      }
    }

    return {
      t,
      f,
      format,
      branchIds: (branches.data ?? []).map((b) => b.id),
      branchName: (id) => (id ? (names.get(id) ?? id) : t('rep.allBranches')),
      day: (iso) => dayFmt.format(utc(iso)),
      // 2026-01-05 is a Monday: index 0 = Monday
      weekday: (i) => weekdayFmt.format(new Date(Date.UTC(2026, 0, 5 + i))),
    }
  }, [t, f, lang, branches.data])
}
