/** Records only the mock server sees, for HR & CRM (Phase 5A). */
import type { AttendanceRecord } from '@/features/attendance/schemas/attendance.schema'
import type { Campaign } from '@/features/marketing/schemas/campaign.schema'
import type { CrmCustomer, CustomerTag, Segment } from '@/features/customers/schemas/crm.schema'
import type { Employee } from '@/features/employees/schemas/employee.schema'
import type { LeaveRequest } from '@/features/leaves/schemas/leave.schema'
import type { LoyaltySettings, PromoRules } from '@/features/loyalty/schemas/loyalty.schema'
import type { Advance, HrRules, PayrollRun } from '@/features/payroll/schemas/payroll.schema'
import type { Reservation, WaitlistEntry } from '@/features/reservations/schemas/reservation.schema'
import type { Review } from '@/features/reviews/schemas/review.schema'
import type { ScheduleShift, ShiftTemplate } from '@/features/scheduling/schemas/schedule.schema'

/** Stored attendance (clock-ins and manager edits) — the rest is derived from the schedule. */
export type StoredAttendance = Omit<AttendanceRecord, 'employeeName' | 'department'>

/** Customer fields an admin can change, kept apart from the generated history. */
export interface CustomerOverride {
  name?: string
  phone?: string
  email?: string | null
  language?: 'en' | 'ar'
  birthday?: string | null
  notes?: string
  manualTags?: CustomerTag[]
  marketingOptIn?: boolean
  pointsAdjustment?: number
  deleted?: boolean
}

export interface PeopleDb {
  /** Anchor for generated history (stable across reloads) */
  seededAt: number
  rules: HrRules
  templates: ShiftTemplate[]
  employees: Employee[]
  /** Weekly rota per employee: template id per weekday (Mon → Sun), null = day off */
  patterns: Record<string, (string | null)[]>
  /** Weeks saved from the scheduler (weekStart → every shift of that week) */
  scheduleWeeks: Record<string, ScheduleShift[]>
  attendance: Record<string, StoredAttendance>
  leaves: LeaveRequest[]
  advances: Advance[]
  payrollRuns: PayrollRun[]
  crm: {
    /** Generated history customers: `crm_0001` … */
    generatedCount: number
    overrides: Record<string, CustomerOverride>
    /** Customers added by staff */
    created: CrmCustomer[]
    segments: Segment[]
  }
  reservations: Reservation[]
  waitlist: WaitlistEntry[]
  nextReservationNumber: number
  loyalty: LoyaltySettings
  promoRules: Record<string, PromoRules>
  campaigns: Campaign[]
  /** Reviews from other sources (Google, aggregators); storefront ratings live on orders */
  reviews: Review[]
  /** Reply / resolved state for reviews built from order ratings */
  reviewState: Record<string, Pick<Review, 'reply' | 'resolved' | 'resolvedAt'>>
  /** Document-expiry notifications already sent: `${employeeId}:${type}:${threshold}` */
  notifiedDocs: string[]
}
