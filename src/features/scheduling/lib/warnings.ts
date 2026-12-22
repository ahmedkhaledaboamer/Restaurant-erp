import type { ScheduleLeaveDay, ScheduleShift, ScheduleWarning } from '../schemas/schedule.schema'
import { segmentMinutes, toMinutesOfDay } from './dates'

/** [start, end) minutes from the day's midnight — an end before the start crosses midnight. */
function ranges(shift: ScheduleShift) {
  return shift.segments.map((s) => {
    const start = toMinutesOfDay(s.start)
    let end = toMinutesOfDay(s.end)
    if (end <= start) end += 24 * 60
    return [start, end] as const
  })
}

function overlaps(a: ScheduleShift, b: ScheduleShift) {
  return ranges(a).some(([s1, e1]) => ranges(b).some(([s2, e2]) => s1 < e2 && s2 < e1))
}

/** Weekly hours per employee. */
export function weeklyHours(shifts: ScheduleShift[]) {
  const map = new Map<string, number>()
  for (const s of shifts)
    map.set(s.employeeId, (map.get(s.employeeId) ?? 0) + segmentMinutes(s.segments) / 60)
  return map
}

/**
 * Conflicts the scheduler shows before saving:
 *  - doubleBooking: two shifts of one employee overlap on the same day
 *  - tooManyHours: more than `maxWeeklyHours` in the week
 *  - leaveOverlap: a shift on a day of approved or pending leave
 */
export function scheduleWarnings(
  shifts: ScheduleShift[],
  leaves: ScheduleLeaveDay[],
  maxWeeklyHours: number,
): ScheduleWarning[] {
  const out: ScheduleWarning[] = []
  const byDay = new Map<string, ScheduleShift[]>()
  for (const s of shifts) {
    const key = `${s.employeeId}:${s.date}`
    byDay.set(key, [...(byDay.get(key) ?? []), s])
  }
  for (const list of byDay.values()) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++)
        if (overlaps(list[i]!, list[j]!)) {
          out.push({ kind: 'doubleBooking', employeeId: list[i]!.employeeId, date: list[i]!.date })
          i = list.length
          break
        }
  }
  for (const [employeeId, hours] of weeklyHours(shifts))
    if (hours > maxWeeklyHours)
      out.push({ kind: 'tooManyHours', employeeId, date: null, hours: Math.round(hours * 10) / 10 })
  const leaveDays = new Set(leaves.map((l) => `${l.employeeId}:${l.date}`))
  for (const key of byDay.keys()) {
    if (!leaveDays.has(key)) continue
    const [employeeId, date] = key.split(':') as [string, string]
    out.push({ kind: 'leaveOverlap', employeeId, date })
  }
  return out
}
