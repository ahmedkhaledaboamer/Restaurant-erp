import { describe, expect, it } from 'vitest'
import type { ScheduleShift } from '../schemas/schedule.schema'
import { scheduleWarnings, weeklyHours } from './warnings'

const shift = (employeeId: string, date: string, start: string, end: string): ScheduleShift => ({
  id: `${employeeId}-${date}-${start}`,
  employeeId,
  date,
  templateId: null,
  segments: [{ start, end }],
  branchId: 'br_dxb01',
  note: '',
})

describe('scheduleWarnings', () => {
  it('flags overlapping shifts on the same day', () => {
    const w = scheduleWarnings(
      [shift('a', '2026-12-21', '07:00', '15:00'), shift('a', '2026-12-21', '14:00', '22:00')],
      [],
      48,
    )
    expect(w).toEqual([{ kind: 'doubleBooking', employeeId: 'a', date: '2026-12-21' }])
  })

  it('does not flag back-to-back shifts', () => {
    expect(
      scheduleWarnings(
        [shift('a', '2026-12-21', '07:00', '15:00'), shift('a', '2026-12-21', '15:00', '23:00')],
        [],
        48,
      ),
    ).toEqual([])
  })

  it('flags weeks above the maximum hours (overnight shifts included)', () => {
    const days = ['21', '22', '23', '24', '25', '26'].map((d) => `2026-12-${d}`)
    const shifts = days.map((d) => shift('b', d, '18:00', '03:00'))
    expect(weeklyHours(shifts).get('b')).toBe(54)
    expect(scheduleWarnings(shifts, [], 48)).toEqual([
      { kind: 'tooManyHours', employeeId: 'b', date: null, hours: 54 },
    ])
  })

  it('flags shifts on leave days', () => {
    const w = scheduleWarnings(
      [shift('c', '2026-12-22', '09:00', '17:00')],
      [{ employeeId: 'c', date: '2026-12-22', type: 'annual', status: 'approved' }],
      48,
    )
    expect(w).toEqual([{ kind: 'leaveOverlap', employeeId: 'c', date: '2026-12-22' }])
  })
})
