/**
 * Day arithmetic on Dubai calendar days ("YYYY-MM-DD"), shared by HR screens and the mock API.
 * Dubai has no DST, so a fixed UTC+4 offset is exact.
 */
export const DUBAI_OFFSET_MS = 4 * 3_600_000
export const DAY_MS = 86_400_000

/** "YYYY-MM-DD" of an instant, in Dubai. */
export function dayKey(ms: number | Date = Date.now()) {
  const t = typeof ms === 'number' ? ms : ms.getTime()
  return new Date(t + DUBAI_OFFSET_MS).toISOString().slice(0, 10)
}

/** Dubai midnight of a day, as epoch ms. */
export const dayStart = (key: string) => Date.parse(`${key}T00:00:00Z`) - DUBAI_OFFSET_MS

export const addDays = (key: string, days: number) =>
  new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)

/** 0 = Monday … 6 = Sunday */
export const weekdayIndex = (key: string) => (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7

/** Monday of the week containing `key`. */
export const weekStartOf = (key: string) => addDays(key, -weekdayIndex(key))

export const weekDays = (weekStart: string) =>
  Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

export const diffDays = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)

/** Every day from `from` to `to`, inclusive. */
export function daysBetween(from: string, to: string) {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

/** Instant of "HH:mm" (Dubai) on a day; times before `after` roll to the next day. */
export function atTime(key: string, hm: string) {
  const [h, m] = hm.split(':').map(Number)
  return dayStart(key) + ((h ?? 0) * 60 + (m ?? 0)) * 60_000
}

export const toMinutesOfDay = (hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

export const fromMinutesOfDay = (minutes: number) => {
  const m = ((minutes % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** "YYYY-MM" of a day key or instant. */
export const monthKey = (key: string | number = Date.now()) =>
  (typeof key === 'number' ? dayKey(key) : key).slice(0, 7)

export function monthDays(period: string) {
  const [y, m] = period.split('-').map(Number)
  const last = new Date(Date.UTC(y!, m!, 0)).getUTCDate()
  return Array.from({ length: last }, (_, i) => `${period}-${String(i + 1).padStart(2, '0')}`)
}

export function addMonths(period: string, months: number) {
  const [y, m] = period.split('-').map(Number)
  const d = new Date(Date.UTC(y!, m! - 1 + months, 1))
  return d.toISOString().slice(0, 7)
}

/** Minutes of a shift's segments (segments crossing midnight count to the next day). */
export function segmentMinutes(segments: { start: string; end: string }[]) {
  return segments.reduce((sum, s) => {
    const a = toMinutesOfDay(s.start)
    let b = toMinutesOfDay(s.end)
    if (b <= a) b += 1440
    return sum + (b - a)
  }, 0)
}
