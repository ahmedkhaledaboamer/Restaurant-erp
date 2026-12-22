import type { Department } from '@/features/employees/schemas/employee.schema'

export interface ShiftSegment {
  /** HH:mm (Dubai) */
  start: string
  end: string
}

export interface ShiftTemplate {
  id: string
  nameEn: string
  nameAr: string
  segments: ShiftSegment[]
  color: 'violet' | 'amber' | 'sky' | 'emerald'
}

export interface ScheduleShift {
  id: string
  employeeId: string
  /** YYYY-MM-DD */
  date: string
  templateId: string | null
  segments: ShiftSegment[]
  branchId: string
  note: string
}

export interface ScheduleEmployee {
  id: string
  name: string
  department: Department
  jobTitle: string
  branchId: string
  /** AED per paid hour (gross ÷ 26 days ÷ 8 h) */
  hourlyCost: number
}

export interface ScheduleLeaveDay {
  employeeId: string
  date: string
  type: string
  status: 'approved' | 'pending'
}

export interface ScheduleWeek {
  weekStart: string
  days: string[]
  employees: ScheduleEmployee[]
  shifts: ScheduleShift[]
  leaves: ScheduleLeaveDay[]
  /** Forecast net sales per day (mock), for labour cost % */
  forecast: Record<string, number>
  templates: ShiftTemplate[]
  maxWeeklyHours: number
  /** True when this week was saved (not generated from each employee's rota) */
  edited: boolean
}

export type ScheduleWarningKind = 'doubleBooking' | 'tooManyHours' | 'leaveOverlap'

export interface ScheduleWarning {
  kind: ScheduleWarningKind
  employeeId: string
  date: string | null
  hours?: number
}
