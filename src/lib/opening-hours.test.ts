import { describe, expect, it } from 'vitest'
import {
  closingTime,
  type DayHours,
  isOpenAt,
  isWithinWindow,
  nextOpening,
  nextWindowStart,
  scheduleSlots,
} from './opening-hours'

/** Dubai is UTC+4 all year: 2026-12-17 is a Thursday. */
const dubai = (iso: string) => new Date(`${iso}+04:00`)

const HOURS: DayHours[] = [
  { day: 'mon', isOpen: true, open: '07:00', close: '23:30' },
  { day: 'tue', isOpen: true, open: '07:00', close: '23:30' },
  { day: 'wed', isOpen: true, open: '07:00', close: '23:30' },
  { day: 'thu', isOpen: true, open: '07:00', close: '01:00' },
  { day: 'fri', isOpen: true, open: '07:00', close: '01:00' },
  { day: 'sat', isOpen: false, open: '08:00', close: '01:00' },
  { day: 'sun', isOpen: true, open: '08:00', close: '23:30' },
]

describe('opening hours (Asia/Dubai)', () => {
  it('knows when the restaurant is open, including past midnight', () => {
    expect(isOpenAt(HOURS, dubai('2026-12-17T06:59'))).toBe(false)
    expect(isOpenAt(HOURS, dubai('2026-12-17T07:00'))).toBe(true)
    expect(isOpenAt(HOURS, dubai('2026-12-17T23:59'))).toBe(true)
    // Thursday's shift runs into Friday 01:00
    expect(isOpenAt(HOURS, dubai('2026-12-18T00:30'))).toBe(true)
    expect(isOpenAt(HOURS, dubai('2026-12-18T01:00'))).toBe(false)
    // Saturday is closed, but Friday's late shift still counts until 01:00
    expect(isOpenAt(HOURS, dubai('2026-12-19T00:45'))).toBe(true)
    expect(isOpenAt(HOURS, dubai('2026-12-19T12:00'))).toBe(false)
  })

  it('finds the closing time and the next opening', () => {
    expect(closingTime(HOURS, dubai('2026-12-17T20:00'))).toEqual(dubai('2026-12-18T01:00'))
    expect(closingTime(HOURS, dubai('2026-12-18T00:30'))).toEqual(dubai('2026-12-18T01:00'))
    expect(closingTime(HOURS, dubai('2026-12-16T05:00'))).toBeNull()
    expect(nextOpening(HOURS, dubai('2026-12-16T05:00'))).toEqual(dubai('2026-12-16T07:00'))
    // Saturday closed → Sunday 08:00
    expect(nextOpening(HOURS, dubai('2026-12-19T12:00'))).toEqual(dubai('2026-12-20T08:00'))
  })

  it('handles daily time windows', () => {
    const breakfast = { from: '07:00', to: '11:30' }
    expect(isWithinWindow(breakfast, dubai('2026-12-17T11:29'))).toBe(true)
    expect(isWithinWindow(breakfast, dubai('2026-12-17T11:30'))).toBe(false)
    expect(nextWindowStart(breakfast, dubai('2026-12-17T06:00'))).toEqual(dubai('2026-12-17T07:00'))
    expect(nextWindowStart(breakfast, dubai('2026-12-17T12:00'))).toEqual(dubai('2026-12-18T07:00'))
    expect(isWithinWindow({ from: '22:00', to: '02:00' }, dubai('2026-12-17T01:00'))).toBe(true)
  })

  it('offers schedule slots only while open, after the lead time', () => {
    const groups = scheduleSlots(HOURS, dubai('2026-12-17T22:50'), { days: 2 })
    const first = groups[0]!
    expect(first.slots[0]).toEqual(dubai('2026-12-17T23:30'))
    // Thursday night continues past midnight until 01:00, Friday reopens at 07:00
    const friday = groups[1]!
    expect(friday.slots[0]).toEqual(dubai('2026-12-18T00:00'))
    expect(friday.slots.some((s) => s.getTime() === dubai('2026-12-18T01:00').getTime())).toBe(
      false,
    )
    expect(friday.slots).toContainEqual(dubai('2026-12-18T07:00'))
  })
})
