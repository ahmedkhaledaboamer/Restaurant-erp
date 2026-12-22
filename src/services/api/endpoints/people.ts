/** Phase 5A endpoints: HR & payroll, CRM, reservations, loyalty, promos, marketing, reviews. */
import type {
  AttendanceCalendar,
  AttendanceEditPayload,
  AttendanceRecord,
  AttendanceSummary,
  AttendanceSummaryRow,
  CheckInStatus,
  ClockResult,
} from '@/features/attendance/schemas/attendance.schema'
import type {
  CrmCustomer,
  CustomerPayload,
  CustomerProfile,
  CustomerStats,
  Segment,
  SegmentWithCount,
} from '@/features/customers/schemas/crm.schema'
import type {
  DocumentPayload,
  EmployeeOption,
  EmployeePayload,
  EmployeeRow,
  ExpiringDocument,
} from '@/features/employees/schemas/employee.schema'
import type {
  LeaveBalance,
  LeavePayload,
  LeaveRequest,
} from '@/features/leaves/schemas/leave.schema'
import type {
  AdminPromo,
  LoyaltyProgramSummary,
  LoyaltySettings,
  PromoPayload,
  PromoStats,
} from '@/features/loyalty/schemas/loyalty.schema'
import type {
  AudiencePreview,
  Campaign,
  CampaignPayload,
} from '@/features/marketing/schemas/campaign.schema'
import type {
  Advance,
  AdvancePayload,
  HrRules,
  LabourSummary,
  PaidFrom,
  PayrollLine,
  PayrollLinePatch,
  PayrollRun,
  PayrollRunSummary,
  PayslipRef,
  StaffPerformance,
} from '@/features/payroll/schemas/payroll.schema'
import type {
  MessageChannel,
  MessageTemplate,
  Reservation,
  ReservationPayload,
  ReservationStatus,
  ReservationTimeline,
  TableSuggestion,
  WaitlistEntry,
  WaitlistPayload,
} from '@/features/reservations/schemas/reservation.schema'
import type { Review, ReviewSummary } from '@/features/reviews/schemas/review.schema'
import type { ScheduleShift, ScheduleWeek } from '@/features/scheduling/schemas/schedule.schema'
import { http } from '../client'
import { serializeListQuery } from '../query-string'
import type { ListQuery, Paginated } from '../types'

const params = (values: Record<string, string | number | null | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(values)) if (v != null && v !== '') p.set(k, String(v))
  return p
}

export interface EmployeeOverview {
  attendance: AttendanceSummary | null
  recent: AttendanceRecord[]
  leaveBalances: LeaveBalance[]
  leaves: LeaveRequest[]
  advances: Advance[]
  payslips: PayslipRef[]
}

export interface RangeQuery {
  from?: string
  to?: string
  branchId?: string | null
}

export const hrApi = {
  /* Employees */
  employees: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<EmployeeRow>>('/hr/employees', {
      params: serializeListQuery(query),
      signal,
    }),
  employeeOptions: () => http.get<EmployeeOption[]>('/hr/employees/options'),
  employee: (id: string) => http.get<EmployeeRow>(`/hr/employees/${id}`),
  employeeOverview: (id: string) => http.get<EmployeeOverview>(`/hr/employees/${id}/overview`),
  createEmployee: (payload: EmployeePayload) => http.post<EmployeeRow>('/hr/employees', payload),
  updateEmployee: (id: string, payload: EmployeePayload) =>
    http.patch<EmployeeRow>(`/hr/employees/${id}`, payload),
  deleteEmployee: (id: string) => http.delete<void>(`/hr/employees/${id}`),
  saveDocument: (id: string, payload: DocumentPayload) =>
    http.put<EmployeeRow>(`/hr/employees/${id}/documents/${payload.type}`, payload),
  deleteDocument: (id: string, type: string) =>
    http.delete<EmployeeRow>(`/hr/employees/${id}/documents/${type}`),
  expiringDocuments: (within = 30) =>
    http.get<ExpiringDocument[]>('/hr/documents/expiring', { params: params({ within }) }),

  /* Schedule */
  schedule: (week: string, branchId: string | null) =>
    http.get<ScheduleWeek>('/hr/schedule', { params: params({ week, branchId }) }),
  saveSchedule: (weekStart: string, branchId: string | null, shifts: ScheduleShift[]) =>
    http.put<{ ok: true }>('/hr/schedule', { weekStart, branchId, shifts }),
  copyPreviousWeek: (weekStart: string, branchId: string | null) =>
    http.post<{ ok: true; copied: number }>('/hr/schedule/copy-previous', { weekStart, branchId }),

  /* Attendance */
  attendance: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<AttendanceRecord>>('/hr/attendance', {
      params: serializeListQuery(query),
      signal,
    }),
  attendanceSummary: (q: RangeQuery) =>
    http.get<AttendanceSummaryRow[]>('/hr/attendance/summary', {
      params: params({ dateFrom: q.from, dateTo: q.to, branchId: q.branchId }),
    }),
  attendanceCalendar: (employeeId: string, month: string) =>
    http.get<AttendanceCalendar>('/hr/attendance/calendar', {
      params: params({ employeeId, month }),
    }),
  editAttendance: (id: string, payload: AttendanceEditPayload) =>
    http.patch<AttendanceRecord>(`/hr/attendance/${encodeURIComponent(id)}`, payload),
  clock: (userId: string, pin: string) => http.post<ClockResult>('/hr/clock', { userId, pin }),
  checkInStatus: () => http.get<CheckInStatus>('/hr/me/check-in'),
  checkIn: (position: { lat: number; lng: number; accuracy: number }) =>
    http.post<ClockResult>('/hr/me/check-in', position),

  /* Leaves */
  leaves: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<LeaveRequest>>('/hr/leaves', { params: serializeListQuery(query), signal }),
  leaveBalances: (employeeId: string, year?: string) =>
    http.get<LeaveBalance[]>('/hr/leaves/balances', { params: params({ employeeId, year }) }),
  leaveCalendar: (from: string, to: string, branchId: string | null) =>
    http.get<LeaveRequest[]>('/hr/leaves/calendar', { params: params({ from, to, branchId }) }),
  requestLeave: (payload: LeavePayload) => http.post<LeaveRequest>('/hr/leaves', payload),
  decideLeave: (id: string, decision: 'approved' | 'rejected', comment: string) =>
    http.post<LeaveRequest>(`/hr/leaves/${id}/decision`, { decision, comment }),
  cancelLeave: (id: string) => http.post<LeaveRequest>(`/hr/leaves/${id}/cancel`),

  /* Payroll */
  payrollRuns: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<PayrollRunSummary>>('/hr/payroll/runs', {
      params: serializeListQuery(query),
      signal,
    }),
  payrollRun: (id: string) => http.get<PayrollRun>(`/hr/payroll/runs/${id}`),
  createPayrollRun: (period: string, branchId: string | null) =>
    http.post<PayrollRun>('/hr/payroll/runs', { period, branchId }),
  recalculateRun: (id: string) => http.post<PayrollRun>(`/hr/payroll/runs/${id}/recalculate`),
  patchPayrollLine: (id: string, employeeId: string, patch: PayrollLinePatch) =>
    http.patch<PayrollRun>(`/hr/payroll/runs/${id}/lines/${employeeId}`, patch),
  approveRun: (id: string) => http.post<PayrollRun>(`/hr/payroll/runs/${id}/approve`),
  payRun: (id: string, paidFrom: PaidFrom) =>
    http.post<PayrollRun>(`/hr/payroll/runs/${id}/pay`, { paidFrom }),
  deleteRun: (id: string) => http.delete<void>(`/hr/payroll/runs/${id}`),
  payslipPreview: (employeeId: string, period: string) =>
    http.get<PayrollLine>('/hr/payroll/preview', { params: params({ employeeId, period }) }),
  advances: () => http.get<Advance[]>('/hr/payroll/advances'),
  createAdvance: (payload: AdvancePayload) => http.post<Advance>('/hr/payroll/advances', payload),
  deleteAdvance: (id: string) => http.delete<void>(`/hr/payroll/advances/${id}`),
  performance: (q: RangeQuery) =>
    http.get<StaffPerformance[]>('/hr/performance', { params: params({ ...q }) }),
  labour: (q: RangeQuery) => http.get<LabourSummary>('/hr/labour', { params: params({ ...q }) }),

  /* Settings */
  rules: () => http.get<HrRules>('/hr/settings'),
  saveRules: (rules: HrRules) => http.put<HrRules>('/hr/settings', rules),
}

export const crmApi = {
  customers: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<CrmCustomer>>('/crm/customers', {
      params: serializeListQuery(query),
      signal,
    }),
  stats: () => http.get<CustomerStats>('/crm/customers/stats'),
  customer: (id: string) => http.get<CustomerProfile>(`/crm/customers/${id}`),
  createCustomer: (payload: CustomerPayload) => http.post<CrmCustomer>('/crm/customers', payload),
  updateCustomer: (id: string, payload: CustomerPayload) =>
    http.patch<CrmCustomer>(`/crm/customers/${id}`, payload),
  deleteCustomer: (id: string) => http.delete<void>(`/crm/customers/${id}`),
  adjustPoints: (id: string, points: number, reason: string) =>
    http.post<CrmCustomer>(`/crm/customers/${id}/points`, { points, reason }),
  segments: () => http.get<SegmentWithCount[]>('/crm/segments'),
  createSegment: (payload: Pick<Segment, 'nameEn' | 'nameAr' | 'filters'>) =>
    http.post<SegmentWithCount>('/crm/segments', payload),
  deleteSegment: (id: string) => http.delete<void>(`/crm/segments/${id}`),
}

export const reservationsApi = {
  list: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<Reservation>>('/reservations', {
      params: serializeListQuery(query),
      signal,
    }),
  timeline: (date: string, branchId: string | null) =>
    http.get<ReservationTimeline>('/reservations/timeline', { params: params({ date, branchId }) }),
  availability: (q: {
    branchId: string
    date: string
    time: string
    duration: number
    partySize: number
    exceptId?: string
  }) => http.get<TableSuggestion[]>('/reservations/availability', { params: params(q) }),
  create: (payload: ReservationPayload) => http.post<Reservation>('/reservations', payload),
  update: (id: string, payload: Partial<ReservationPayload>) =>
    http.patch<Reservation>(`/reservations/${id}`, payload),
  setStatus: (id: string, status: ReservationStatus) =>
    http.post<Reservation>(`/reservations/${id}/status`, { status }),
  message: (id: string, channel: MessageChannel, template: MessageTemplate) =>
    http.post<Reservation>(`/reservations/${id}/message`, { channel, template }),
  remove: (id: string) => http.delete<void>(`/reservations/${id}`),
  waitlist: (branchId: string | null) =>
    http.get<WaitlistEntry[]>('/waitlist', { params: params({ branchId }) }),
  addToWaitlist: (payload: WaitlistPayload & { branchId: string }) =>
    http.post<WaitlistEntry>('/waitlist', payload),
  setWaitlistStatus: (id: string, status: WaitlistEntry['status']) =>
    http.patch<WaitlistEntry>(`/waitlist/${id}`, { status }),
}

export const loyaltyApi = {
  settings: () => http.get<LoyaltySettings>('/loyalty/settings'),
  saveSettings: (settings: LoyaltySettings) =>
    http.put<LoyaltySettings>('/loyalty/settings', settings),
  summary: () => http.get<LoyaltyProgramSummary>('/loyalty/summary'),
  promos: () => http.get<AdminPromo[]>('/promos'),
  promoStats: (code: string) => http.get<PromoStats>(`/promos/${code}/stats`),
  createPromo: (payload: PromoPayload) => http.post<AdminPromo>('/promos', payload),
  updatePromo: (code: string, payload: PromoPayload) =>
    http.put<AdminPromo>(`/promos/${code}`, payload),
  togglePromo: (code: string, active: boolean) =>
    http.post<AdminPromo>(`/promos/${code}/toggle`, { active }),
  deletePromo: (code: string) => http.delete<void>(`/promos/${code}`),
}

export const marketingApi = {
  campaigns: () => http.get<Campaign[]>('/marketing/campaigns'),
  audience: (filters: Record<string, string>) =>
    http.post<AudiencePreview>('/marketing/audience', { filters }),
  create: (payload: CampaignPayload) => http.post<Campaign>('/marketing/campaigns', payload),
  send: (id: string) => http.post<Campaign>(`/marketing/campaigns/${id}/send`),
  remove: (id: string) => http.delete<void>(`/marketing/campaigns/${id}`),
}

export const reviewsApi = {
  list: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<Review>>('/reviews', { params: serializeListQuery(query), signal }),
  summary: (q: RangeQuery) =>
    http.get<ReviewSummary>('/reviews/summary', { params: params({ ...q }) }),
  reply: (id: string, text: string) => http.post<Review>(`/reviews/${id}/reply`, { text }),
  resolve: (id: string, resolved: boolean) =>
    http.post<Review>(`/reviews/${id}/resolve`, { resolved }),
}
