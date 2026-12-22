import { z } from 'zod'
import type { Department } from '@/features/employees/schemas/employee.schema'

/**
 * Payroll data shared with accounting (5B derives payroll journal entries from paid runs):
 *  - gross = basic + allowances + overtime + tips
 *  - net = gross − totalDeductions
 * All amounts in AED (2 decimals).
 */
export const PAYROLL_STATUSES = ['draft', 'approved', 'paid'] as const
export type PayrollStatus = (typeof PAYROLL_STATUSES)[number]

export const PAID_FROM = ['bank', 'cash'] as const
export type PaidFrom = (typeof PAID_FROM)[number]

export interface PayrollAllowances {
  housing: number
  transport: number
  food: number
  other: number
}

export interface PayrollDeductions {
  absence: number
  late: number
  advance: number
  penalty: number
  other: number
}

export interface PayrollLine {
  employeeId: string
  employeeCode: string
  employeeName: string
  department: Department
  jobTitle: string
  branchId: string
  iban: string
  basic: number
  allowances: PayrollAllowances
  overtimeHours: number
  overtime: number
  tips: number
  deductions: PayrollDeductions
  absentDays: number
  lateMinutes: number
  /** Advance/loan instalments deducted in this run */
  advanceIds: string[]
  gross: number
  totalDeductions: number
  net: number
  note: string
}

export interface PayrollTotals {
  employees: number
  basic: number
  allowances: number
  overtime: number
  tips: number
  gross: number
  deductions: number
  net: number
}

export interface PayrollRun {
  id: string
  number: string
  /** YYYY-MM */
  period: string
  /** null = all branches */
  branchId: string | null
  status: PayrollStatus
  lines: PayrollLine[]
  totals: PayrollTotals
  createdAt: string
  createdBy: { id: string; name: string }
  approvedAt: string | null
  approvedBy: { id: string; name: string } | null
  paidAt: string | null
  paidFrom: PaidFrom | null
}

export type PayrollRunSummary = Omit<PayrollRun, 'lines'>

export interface PayrollLinePatch {
  penalty?: number
  other?: number
  note?: string
}

export const ADVANCE_TYPES = ['advance', 'loan'] as const
export type AdvanceType = (typeof ADVANCE_TYPES)[number]

export interface Advance {
  id: string
  employeeId: string
  employeeName: string
  type: AdvanceType
  amount: number
  instalments: number
  instalmentAmount: number
  /** First payroll month that deducts it (YYYY-MM) */
  startPeriod: string
  paidInstalments: number
  remaining: number
  status: 'active' | 'settled'
  reason: string
  createdAt: string
  approvedBy: { id: string; name: string } | null
}

export const advanceFormSchema = z.object({
  employeeId: z.string().min(1, 'validation.required'),
  type: z.enum(ADVANCE_TYPES),
  amount: z.coerce
    .number({ invalid_type_error: 'validation.number' })
    .positive('validation.positive'),
  instalments: z.coerce.number().int().min(1).max(24),
  startPeriod: z.string().regex(/^\d{4}-\d{2}$/, 'validation.required'),
  reason: z.string().trim().min(2, 'validation.minChars2').max(200),
})
export type AdvanceFormValues = z.input<typeof advanceFormSchema>
export type AdvancePayload = z.output<typeof advanceFormSchema>

/* ─── HR rules (settings) ───────────────────────────────────────────────── */

export const DAILY_WAGE_BASES = ['basic30', 'basic365'] as const
export type DailyWageBasis = (typeof DAILY_WAGE_BASES)[number]

export interface GratuityRules {
  /** Days of basic salary per year for the first 5 years */
  daysFirstFiveYears: number
  /** Days of basic salary per year after 5 years */
  daysAfterFiveYears: number
  /** Total gratuity cannot exceed this many years of basic salary */
  capYears: number
  /** Minimum continuous service (years) to be eligible */
  minServiceYears: number
  dailyWageBasis: DailyWageBasis
}

export interface HrRules {
  /** Overtime pay multiplier of the hourly basic rate (1.25 = 125%) */
  overtimeRate: number
  /** Minutes late per day that are not deducted */
  lateToleranceMinutes: number
  /** Scheduling warning threshold */
  maxWeeklyHours: number
  /** Working hours per day used for hourly rates */
  hoursPerDay: number
  /** Departments that share the tips pool, split by hours worked */
  tipsDepartments: Department[]
  gratuity: GratuityRules
}

export const DEFAULT_HR_RULES: HrRules = {
  overtimeRate: 1.25,
  lateToleranceMinutes: 10,
  maxWeeklyHours: 48,
  hoursPerDay: 8,
  tipsDepartments: ['service', 'cashier', 'kitchen'],
  gratuity: {
    daysFirstFiveYears: 21,
    daysAfterFiveYears: 30,
    capYears: 2,
    minServiceYears: 1,
    dailyWageBasis: 'basic30',
  },
}

/* ─── Staff performance ─────────────────────────────────────────────────── */

export interface StaffPerformance {
  userId: string
  name: string
  role: 'waiter' | 'cashier'
  branchId: string | null
  orders: number
  sales: number
  averageTicket: number
  guests: number
  voids: number
  voidAmount: number
  tips: number
  rating: number | null
  ratingsCount: number
}

/** GET /hr/labour — planned (schedule) vs. paid (payroll) labour cost. */
export interface LabourSummary {
  from: string
  to: string
  branchId: string | null
  scheduledCost: number
  scheduledHours: number
  forecastSales: number
  /** Scheduled cost ÷ forecast sales × 100 */
  labourPercent: number | null
  paidGross: number
  paidNet: number
  paidTips: number
}

export interface PayslipRef {
  runId: string
  number: string
  period: string
  status: PayrollStatus
  paidAt: string | null
  net: number
}
