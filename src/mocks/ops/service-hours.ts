/**
 * Service windows for the seed. Every seeded order falls inside the restaurant's opening hours
 * (Asia/Dubai), so dashboards, hourly charts and heatmaps never show trading behind closed doors.
 */
import { type DayHours, dubaiMidnight, dubaiParts, toMinutes } from '@/lib/opening-hours'

const MIN = 60_000
const DAY = 24 * 60 * MIN

export interface ServiceWindow {
  /** Doors open */
  open: number
  /** Doors close: the next calendar day for a late service */
  close: number
}

/** The service that starts on the Dubai day `dayOffset` days from `ref`, or null when closed. */
export function serviceOn(
  hours: readonly DayHours[],
  ref: number,
  dayOffset = 0,
): ServiceWindow | null {
  const midnight = dubaiMidnight(new Date(ref), dayOffset).getTime()
  const { day } = dubaiParts(new Date(midnight))
  const today = hours.find((h) => h.day === day)
  if (!today?.isOpen) return null
  const open = midnight + toMinutes(today.open) * MIN
  let close = midnight + toMinutes(today.close) * MIN
  if (close <= open) close += DAY
  return { open, close }
}

/**
 * The last `count` services that have started by `now`, oldest first. The newest one is still
 * running when `now` is before its close.
 */
export function recentServices(
  hours: readonly DayHours[],
  now: number,
  count: number,
): ServiceWindow[] {
  const services: ServiceWindow[] = []
  for (let offset = 0; offset > -14 && services.length < count; offset--) {
    const service = serviceOn(hours, now, offset)
    if (service && service.open <= now) services.unshift(service)
  }
  return services
}

/** The service running at `now`, or null when the doors are closed. */
export function serviceAt(hours: readonly DayHours[], now: number): ServiceWindow | null {
  const last = recentServices(hours, now, 1)[0]
  return last && last.close > now ? last : null
}
