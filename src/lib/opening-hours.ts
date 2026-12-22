/**
 * Opening hours and time windows, always evaluated in Asia/Dubai.
 * The UAE has no daylight saving time, so a fixed UTC+4 offset is exact.
 * Windows whose close time is not after their open time run past midnight.
 */
import { WEEK_DAYS, type WeekDay } from '@/features/settings/schemas/settings.schema'

const DUBAI_OFFSET_MS = 4 * 60 * 60_000
const DAY_MS = 24 * 60 * 60_000

export interface Window {
  from: string
  to: string
}

export interface DayHours {
  day: WeekDay
  isOpen: boolean
  open: string
  close: string
}

/** "07:30" → 450 */
export const toMinutes = (hm: string) => {
  const [h = 0, m = 0] = hm.split(':').map(Number)
  return h * 60 + m
}

/** 450 → "07:30" */
export const fromMinutes = (minutes: number) => {
  const m = ((minutes % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Dubai wall-clock parts for an instant. */
export function dubaiParts(now: Date = new Date()) {
  const local = new Date(now.getTime() + DUBAI_OFFSET_MS)
  const jsDay = local.getUTCDay() // 0 = Sunday
  return {
    day: WEEK_DAYS[(jsDay + 6) % 7]!,
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
    /** Midnight (Dubai) of this day, as an instant */
    midnight: new Date(Math.floor(local.getTime() / DAY_MS) * DAY_MS - DUBAI_OFFSET_MS),
  }
}

/** Instant for "HH:mm" Dubai time on the Dubai day of `ref` (+ dayOffset days). */
export function dubaiTime(hm: string, ref: Date = new Date(), dayOffset = 0) {
  const { midnight } = dubaiParts(ref)
  return new Date(midnight.getTime() + dayOffset * DAY_MS + toMinutes(hm) * 60_000)
}

const crossesMidnight = (w: Window) => toMinutes(w.to) <= toMinutes(w.from)

/** Is the Dubai time of `now` inside a daily window? */
export function isWithinWindow(window: Window, now: Date = new Date()) {
  const { minutes } = dubaiParts(now)
  const from = toMinutes(window.from)
  const to = toMinutes(window.to)
  return crossesMidnight(window) ? minutes >= from || minutes < to : minutes >= from && minutes < to
}

const hoursFor = (hours: DayHours[], day: WeekDay) => hours.find((h) => h.day === day)
const previousDay = (day: WeekDay) => WEEK_DAYS[(WEEK_DAYS.indexOf(day) + 6) % 7]!

export function isOpenAt(hours: DayHours[], now: Date = new Date()) {
  const { day, minutes } = dubaiParts(now)
  const today = hoursFor(hours, day)
  if (today?.isOpen) {
    const w = { from: today.open, to: today.close }
    if (crossesMidnight(w) ? minutes >= toMinutes(w.from) : isWithinWindow(w, now)) return true
  }
  // Yesterday's late shift running past midnight
  const yesterday = hoursFor(hours, previousDay(day))
  if (yesterday?.isOpen && crossesMidnight({ from: yesterday.open, to: yesterday.close }))
    return minutes < toMinutes(yesterday.close)
  return false
}

/** The next opening instant within the coming week, or null when always closed. */
export function nextOpening(hours: DayHours[], now: Date = new Date()): Date | null {
  if (isOpenAt(hours, now)) return now
  const { day } = dubaiParts(now)
  const start = WEEK_DAYS.indexOf(day)
  for (let offset = 0; offset <= 7; offset++) {
    const d = hoursFor(hours, WEEK_DAYS[(start + offset) % 7]!)
    if (!d?.isOpen) continue
    const at = dubaiTime(d.open, now, offset)
    if (at.getTime() > now.getTime()) return at
  }
  return null
}

/** Today's closing instant (handles past-midnight closing), or null when closed now. */
export function closingTime(hours: DayHours[], now: Date = new Date()): Date | null {
  if (!isOpenAt(hours, now)) return null
  const { day, minutes } = dubaiParts(now)
  const yesterday = hoursFor(hours, previousDay(day))
  if (
    yesterday?.isOpen &&
    crossesMidnight({ from: yesterday.open, to: yesterday.close }) &&
    minutes < toMinutes(yesterday.close)
  )
    return dubaiTime(yesterday.close, now)
  const today = hoursFor(hours, day)!
  return dubaiTime(today.close, now, crossesMidnight({ from: today.open, to: today.close }) ? 1 : 0)
}

/** Next instant (after `now`) when a daily window opens. */
export function nextWindowStart(window: Window, now: Date = new Date()) {
  const today = dubaiTime(window.from, now)
  return today.getTime() > now.getTime() ? today : dubaiTime(window.from, now, 1)
}

/** Start of the Dubai day `dayOffset` days after `ref`. */
export const dubaiMidnight = (ref: Date = new Date(), dayOffset = 0) =>
  new Date(dubaiParts(ref).midnight.getTime() + dayOffset * DAY_MS)

/**
 * Bookable time slots for scheduled pickup/delivery, grouped by Dubai day: every `stepMinutes`
 * while open, starting `leadMinutes` from now, for `days` days (today included).
 */
export function scheduleSlots(
  hours: DayHours[],
  now: Date = new Date(),
  { days = 3, stepMinutes = 15, leadMinutes = 30 } = {},
): { day: Date; slots: Date[] }[] {
  const step = stepMinutes * 60_000
  const earliest = now.getTime() + leadMinutes * 60_000
  const first = Math.ceil(earliest / step) * step
  const groups: { day: Date; slots: Date[] }[] = []
  for (let d = 0; d < days; d++) {
    const start = dubaiMidnight(now, d).getTime()
    const end = start + DAY_MS
    const slots: Date[] = []
    for (let t = Math.max(first, start); t < end; t += step) {
      const at = new Date(t)
      if (isOpenAt(hours, at)) slots.push(at)
    }
    if (slots.length) groups.push({ day: new Date(start), slots })
  }
  return groups
}
