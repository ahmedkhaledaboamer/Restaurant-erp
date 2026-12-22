import type { AttendanceSummary } from '@/features/attendance/schemas/attendance.schema'
import { type Employee, salaryTotal } from '@/features/employees/schemas/employee.schema'
import type {
  Advance,
  HrRules,
  PayrollDeductions,
  PayrollLine,
  PayrollTotals,
} from '../schemas/payroll.schema'

/** Money in AED rounded to fils (2 decimals) without float drift. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/** Days in the period used for daily rates: UAE practice is 30 days per month. */
export const DAYS_PER_MONTH = 30

/** Hourly basic rate: basic ÷ 30 days ÷ hours per day. */
export const hourlyRate = (basic: number, rules: Pick<HrRules, 'hoursPerDay'>) =>
  basic / DAYS_PER_MONTH / rules.hoursPerDay

/** Daily gross rate for absence deductions: (basic + allowances) ÷ 30. */
export const dailyGrossRate = (employee: Pick<Employee, 'salary'>) =>
  salaryTotal(employee.salary) / DAYS_PER_MONTH

/** Instalment an advance deducts in `period`, if any. */
export function advanceInstalment(advance: Advance, period: string): number {
  if (advance.status !== 'active' || period < advance.startPeriod) return 0
  if (advance.remaining <= 0) return 0
  return round2(Math.min(advance.instalmentAmount, advance.remaining))
}

export interface PayrollInput {
  employee: Pick<
    Employee,
    'id' | 'code' | 'name' | 'department' | 'jobTitle' | 'branchId' | 'iban' | 'salary'
  >
  attendance: Pick<
    AttendanceSummary,
    'absentDays' | 'deductibleLateMinutes' | 'lateMinutes' | 'overtimeMinutes'
  >
  rules: Pick<HrRules, 'overtimeRate' | 'hoursPerDay'>
  /** The employee's share of the tips pool */
  tips: number
  advances: Advance[]
  period: string
  penalty?: number
  other?: number
  note?: string
}

/**
 * One employee's payroll line:
 *  - overtime = overtime hours × hourly basic × overtime rate
 *  - absence = absent days × daily gross; late = deductible late hours × hourly basic
 *  - net never goes below 0 (deductions are capped at gross)
 */
export function calculatePayrollLine(input: PayrollInput): PayrollLine {
  const { employee, attendance, rules, period } = input
  const { basic, housing, transport, food, other } = employee.salary
  const hourly = hourlyRate(basic, rules)
  const overtimeHours = round2(attendance.overtimeMinutes / 60)
  const overtime = round2(overtimeHours * hourly * rules.overtimeRate)
  const tips = round2(input.tips)
  const gross = round2(basic + housing + transport + food + other + overtime + tips)

  const dueAdvances = input.advances
    .filter((a) => a.employeeId === employee.id)
    .map((a) => ({ id: a.id, amount: advanceInstalment(a, period) }))
    .filter((a) => a.amount > 0)

  const deductions: PayrollDeductions = {
    absence: round2(attendance.absentDays * dailyGrossRate(employee)),
    late: round2((attendance.deductibleLateMinutes / 60) * hourly),
    advance: round2(dueAdvances.reduce((s, a) => s + a.amount, 0)),
    penalty: round2(input.penalty ?? 0),
    other: round2(input.other ?? 0),
  }
  const requested = round2(Object.values(deductions).reduce((s, v) => s + v, 0))
  const totalDeductions = Math.min(requested, gross)

  return {
    employeeId: employee.id,
    employeeCode: employee.code,
    employeeName: employee.name,
    department: employee.department,
    jobTitle: employee.jobTitle,
    branchId: employee.branchId,
    iban: employee.iban,
    basic,
    allowances: { housing, transport, food, other },
    overtimeHours,
    overtime,
    tips,
    deductions,
    absentDays: attendance.absentDays,
    lateMinutes: attendance.lateMinutes,
    advanceIds: dueAdvances.map((a) => a.id),
    gross,
    totalDeductions,
    net: round2(gross - totalDeductions),
    note: input.note ?? '',
  }
}

/** Recomputes a line after a manual penalty / other deduction change. */
export function applyLinePatch(
  line: PayrollLine,
  patch: { penalty?: number; other?: number; note?: string },
): PayrollLine {
  const deductions = {
    ...line.deductions,
    penalty: round2(patch.penalty ?? line.deductions.penalty),
    other: round2(patch.other ?? line.deductions.other),
  }
  const requested = round2(Object.values(deductions).reduce((s, v) => s + v, 0))
  const totalDeductions = Math.min(requested, line.gross)
  return {
    ...line,
    deductions,
    totalDeductions,
    net: round2(line.gross - totalDeductions),
    note: patch.note ?? line.note,
  }
}

export function payrollTotals(lines: PayrollLine[]): PayrollTotals {
  const sum = (f: (l: PayrollLine) => number) => round2(lines.reduce((s, l) => s + f(l), 0))
  return {
    employees: lines.length,
    basic: sum((l) => l.basic),
    allowances: sum(
      (l) => l.allowances.housing + l.allowances.transport + l.allowances.food + l.allowances.other,
    ),
    overtime: sum((l) => l.overtime),
    tips: sum((l) => l.tips),
    gross: sum((l) => l.gross),
    deductions: sum((l) => l.totalDeductions),
    net: sum((l) => l.net),
  }
}

/**
 * Splits a tips pool by hours worked among eligible employees.
 * Rounds to fils; the last employee absorbs the rounding remainder so the split adds up.
 */
export function splitTips(
  pool: number,
  hoursByEmployee: { employeeId: string; hours: number }[],
): Record<string, number> {
  const eligible = hoursByEmployee.filter((h) => h.hours > 0)
  const totalHours = eligible.reduce((s, h) => s + h.hours, 0)
  const out: Record<string, number> = {}
  if (pool <= 0 || totalHours === 0) return out
  let allocated = 0
  eligible.forEach((h, i) => {
    const share =
      i === eligible.length - 1 ? round2(pool - allocated) : round2((pool * h.hours) / totalHours)
    allocated = round2(allocated + share)
    out[h.employeeId] = share
  })
  return out
}
