import { TZDate } from '@date-fns/tz'
import { endOfMonth, format, startOfMonth, subDays, subMonths } from 'date-fns'
import { APP_TIMEZONE, formatDate } from '@/lib/format'
import type { DateRangeValue } from './types'

const day = (d: Date) => format(d, 'yyyy-MM-dd')

export type DatePresetKey = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth'

export const DATE_PRESETS: DatePresetKey[] = [
  'today',
  'yesterday',
  'last7',
  'last30',
  'thisMonth',
  'lastMonth',
]

/** Presets are computed on the Asia/Dubai calendar. */
export function presetRange(key: DatePresetKey): DateRangeValue {
  const now = new TZDate(Date.now(), APP_TIMEZONE)
  switch (key) {
    case 'today':
      return { from: day(now), to: day(now) }
    case 'yesterday': {
      const y = subDays(now, 1)
      return { from: day(y), to: day(y) }
    }
    case 'last7':
      return { from: day(subDays(now, 6)), to: day(now) }
    case 'last30':
      return { from: day(subDays(now, 29)), to: day(now) }
    case 'thisMonth':
      return { from: day(startOfMonth(now)), to: day(now) }
    case 'lastMonth': {
      const prev = subMonths(now, 1)
      return { from: day(startOfMonth(prev)), to: day(endOfMonth(prev)) }
    }
  }
}

export function matchPreset(value: DateRangeValue | undefined): DatePresetKey | null {
  if (!value?.from || !value.to) return null
  return (
    DATE_PRESETS.find((k) => {
      const r = presetRange(k)
      return r.from === value.from && r.to === value.to
    }) ?? null
  )
}

/** "yyyy-MM-dd" → local Date (calendar day, no timezone shift) */
export function parseDay(value: string | undefined): Date | undefined {
  if (!value) return undefined
  const [y, m, d] = value.split('-').map(Number)
  if (!y || !m || !d) return undefined
  return new Date(y, m - 1, d)
}

export const toDay = (date: Date | undefined) => (date ? day(date) : undefined)

/** Formats a calendar day string as "05 Mar 2025" */
export const formatDay = (value: string) => formatDate(`${value}T12:00:00+04:00`)
