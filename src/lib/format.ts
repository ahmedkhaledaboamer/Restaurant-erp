import { TZDate } from '@date-fns/tz'
import { format, formatDistanceToNowStrict, isValid } from 'date-fns'
import { ar, enGB } from 'date-fns/locale'
import i18n from '@/lib/i18n'

export const APP_TIMEZONE = 'Asia/Dubai'
export const APP_CURRENCY = 'AED'

export type Lang = 'en' | 'ar'
type DateInput = Date | string | number | null | undefined

const currentLang = (): Lang => (i18n.language === 'ar' ? 'ar' : 'en')
const dateLocale = (lang: Lang) => (lang === 'ar' ? ar : enGB)

function toDubai(value: DateInput): TZDate | null {
  if (value == null || value === '') return null
  const date = value instanceof Date ? value : new Date(value)
  if (!isValid(date)) return null
  return new TZDate(date.getTime(), APP_TIMEZONE)
}

const numberFormatters = new Map<string, Intl.NumberFormat>()
function nf(options: Intl.NumberFormatOptions) {
  // Latin digits in both languages (standard in UAE business documents).
  const key = JSON.stringify(options)
  let f = numberFormatters.get(key)
  if (!f) {
    f = new Intl.NumberFormat('en-US', options)
    numberFormatters.set(key, f)
  }
  return f
}

/** "AED 1,250.00" (en) · "1,250.00 د.إ" (ar) */
export function formatCurrency(amount: number, lang: Lang = currentLang()) {
  const value = nf({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)
  return lang === 'ar' ? `${value} د.إ` : `${APP_CURRENCY} ${value}`
}

/** Compact currency for KPI tiles: "AED 12.4K" */
export function formatCurrencyCompact(amount: number, lang: Lang = currentLang()) {
  const value = nf({ notation: 'compact', maximumFractionDigits: 1 }).format(amount)
  return lang === 'ar' ? `${value} د.إ` : `${APP_CURRENCY} ${value}`
}

export function formatNumber(value: number, options: Intl.NumberFormatOptions = {}) {
  return nf(options).format(value)
}

export function formatPercent(value: number, fractionDigits = 1) {
  return `${nf({ minimumFractionDigits: 0, maximumFractionDigits: fractionDigits }).format(value)}%`
}

/** 05 Mar 2025 — always in Asia/Dubai */
export function formatDate(value: DateInput, lang: Lang = currentLang()) {
  const d = toDubai(value)
  return d ? format(d, 'dd MMM yyyy', { locale: dateLocale(lang) }) : '—'
}

/** 05 Mar 2025, 14:32 — always in Asia/Dubai */
export function formatDateTime(value: DateInput, lang: Lang = currentLang()) {
  const d = toDubai(value)
  return d ? format(d, 'dd MMM yyyy, HH:mm', { locale: dateLocale(lang) }) : '—'
}

export function formatTime(value: DateInput, lang: Lang = currentLang()) {
  const d = toDubai(value)
  return d ? format(d, 'HH:mm', { locale: dateLocale(lang) }) : '—'
}

/** 12-hour clock for customers: "7:00 AM" / "7:00 ص" — always in Asia/Dubai */
export function formatClock(value: DateInput, lang: Lang = currentLang()) {
  const d = toDubai(value)
  return d ? format(d, 'h:mm a', { locale: dateLocale(lang) }) : '—'
}

/** Short weekday: "Sat" / "السبت" — in Asia/Dubai */
export function formatWeekday(value: DateInput, lang: Lang = currentLang()) {
  const d = toDubai(value)
  return d ? format(d, lang === 'ar' ? 'EEEE' : 'EEE', { locale: dateLocale(lang) }) : '—'
}

/** "3 hours ago" / "منذ 3 ساعات" */
export function formatRelative(value: DateInput, lang: Lang = currentLang()) {
  if (value == null || value === '') return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (!isValid(date)) return '—'
  return formatDistanceToNowStrict(date, { addSuffix: true, locale: dateLocale(lang) })
}

/** yyyy-MM-dd for the given date in Asia/Dubai (used for API date filters). */
export function toIsoDay(value: DateInput) {
  const d = toDubai(value)
  return d ? format(d, 'yyyy-MM-dd') : ''
}

/** "+971501234567" → "+971 50 123 4567" */
export function formatPhone(phone: string | null | undefined) {
  if (!phone) return '—'
  const m = phone.replace(/\s+/g, '').match(/^\+971(5\d)(\d{3})(\d{4})$/)
  if (m) return `+971 ${m[1]} ${m[2]} ${m[3]}`
  const l = phone.replace(/\s+/g, '').match(/^\+971(\d)(\d{3})(\d{4})$/)
  if (l) return `+971 ${l[1]} ${l[2]} ${l[3]}`
  return phone
}

export function getDateLocale(lang: Lang = currentLang()) {
  return dateLocale(lang)
}
