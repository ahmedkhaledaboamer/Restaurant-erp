import type { ScheduleShift } from '@/features/scheduling/schemas/schedule.schema'

export const ATTENDANCE_STATUSES = ['present', 'late', 'absent', 'onLeave'] as const
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]

export const ATTENDANCE_SOURCES = ['pos', 'mobile', 'manual', 'system'] as const
export type AttendanceSource = (typeof ATTENDANCE_SOURCES)[number]

export interface AttendanceRecord {
  /** `${employeeId}:${date}` */
  id: string
  employeeId: string
  employeeName: string
  department: string
  branchId: string
  date: string
  scheduledIn: string | null
  scheduledOut: string | null
  /** ISO timestamps */
  actualIn: string | null
  actualOut: string | null
  lateMinutes: number
  earlyLeaveMinutes: number
  overtimeMinutes: number
  workedMinutes: number
  status: AttendanceStatus
  source: AttendanceSource
  edited: { by: string; reason: string; at: string } | null
}

export interface AttendanceSummary {
  employeeId: string
  scheduledDays: number
  presentDays: number
  lateDays: number
  absentDays: number
  leaveDays: number
  lateMinutes: number
  /** Late minutes beyond the daily tolerance */
  deductibleLateMinutes: number
  overtimeMinutes: number
  workedMinutes: number
}

export interface ClockResult {
  employeeName: string
  action: 'in' | 'out'
  at: string
  lateMinutes: number
  workedMinutes: number
}

export interface AttendanceEditPayload {
  actualIn: string | null
  actualOut: string | null
  status: AttendanceStatus
  reason: string
}

export interface CheckInStatus {
  employee: { id: string; name: string; branchId: string } | null
  branch: { id: string; nameEn: string; nameAr: string; lat: number; lng: number } | null
  today: AttendanceRecord | null
  radiusMeters: number
}

export interface AttendanceSummaryRow extends AttendanceSummary {
  employeeName: string
  department: string
}

export interface AttendanceCalendar {
  employee: { id: string; name: string; branchId: string }
  days: string[]
  records: AttendanceRecord[]
  shifts: ScheduleShift[]
}
