/**
 * Report feeds over the Phase 5A API (HR, payroll, CRM, loyalty, reservations, reviews). They pull
 * a whole range in one request (server-side date/branch filters) and map 5A's records into the flat
 * rows the reports center renders, exports and prints. Errors propagate to the report's error state.
 */
import {
  crmApi,
  hrApi,
  loyaltyApi,
  reservationsApi,
  reviewsApi,
} from '@/services/api/endpoints/people'

const ALL = 10_000
const hours = (minutes: number) => Math.round((minutes / 60) * 10) / 10

export interface Range {
  from: string
  to: string
  branchId: string | null
}

const branchFilter = (branchId: string | null) => (branchId ? [branchId] : undefined)

export interface ReservationRow {
  id: string
  code: string
  branchId: string
  name: string
  partySize: number
  date: string
  time: string
  status: string
  tables: string
  source: string
}

export interface ReviewRow {
  id: string
  branchId: string
  source: string
  customerName: string
  rating: number
  comment: string
  createdAt: string
  resolved: boolean
}

export interface AttendanceRow {
  employeeId: string
  employeeName: string
  department: string
  scheduledDays: number
  presentDays: number
  lateDays: number
  absentDays: number
  leaveDays: number
  lateMinutes: number
  overtimeHours: number
  workedHours: number
}

export interface PayrollRunRow {
  id: string
  number: string
  period: string
  branchId: string | null
  status: string
  employees: number
  basic: number
  allowances: number
  overtime: number
  tips: number
  gross: number
  deductions: number
  net: number
  paidAt: string | null
}

export const peopleFeeds = {
  expiringDocuments: async (within: number, branchId: string | null) =>
    (await hrApi.expiringDocuments(within)).filter((d) => !branchId || d.branchId === branchId),

  reservations: async (r: Range): Promise<ReservationRow[]> => {
    const page = await reservationsApi.list({
      page: 1,
      pageSize: ALL,
      sort: [{ id: 'date', desc: false }],
      filters: { date: { from: r.from, to: r.to }, branch: branchFilter(r.branchId) },
    })
    return page.data.map((x) => ({
      id: x.id,
      code: x.code,
      branchId: x.branchId,
      name: x.name,
      partySize: x.partySize,
      date: x.date,
      time: x.time,
      status: x.status,
      tables: (x.tableNumbers ?? []).join(', '),
      source: x.source,
    }))
  },

  reviews: async (r: Range): Promise<ReviewRow[]> => {
    const page = await reviewsApi.list({
      page: 1,
      pageSize: ALL,
      sort: [{ id: 'createdAt', desc: true }],
      filters: { createdAt: { from: r.from, to: r.to }, branch: branchFilter(r.branchId) },
    })
    return page.data.map((x) => ({
      id: x.id,
      branchId: x.branchId,
      source: x.source,
      customerName: x.customerName,
      rating: x.rating,
      comment: x.comment ?? '',
      createdAt: x.createdAt,
      resolved: x.resolved,
    }))
  },

  reviewSummary: (r: Range) => reviewsApi.summary(r),

  attendance: async (r: Range): Promise<AttendanceRow[]> =>
    (await hrApi.attendanceSummary(r)).map((a) => ({
      employeeId: a.employeeId,
      employeeName: a.employeeName,
      department: a.department,
      scheduledDays: a.scheduledDays,
      presentDays: a.presentDays,
      lateDays: a.lateDays,
      absentDays: a.absentDays,
      leaveDays: a.leaveDays,
      lateMinutes: a.lateMinutes,
      overtimeHours: hours(a.overtimeMinutes),
      workedHours: hours(a.workedMinutes),
    })),

  staffPerformance: (r: Range) => hrApi.performance(r),

  /** Payroll runs whose period overlaps the range (newest first). */
  payrollRuns: async (r: Range): Promise<PayrollRunRow[]> => {
    const page = await hrApi.payrollRuns({
      page: 1,
      pageSize: 500,
      sort: [{ id: 'period', desc: true }],
    })
    return page.data
      .filter(
        (run) =>
          run.period >= r.from.slice(0, 7) &&
          run.period <= r.to.slice(0, 7) &&
          (!r.branchId || run.branchId === null || run.branchId === r.branchId),
      )
      .map((run) => ({
        id: run.id,
        number: run.number,
        period: run.period,
        branchId: run.branchId,
        status: run.status,
        ...run.totals,
        paidAt: run.paidAt,
      }))
  },

  labour: (r: Range) => hrApi.labour(r),
  customers: () => crmApi.stats(),
  loyalty: () => loyaltyApi.summary(),
}
