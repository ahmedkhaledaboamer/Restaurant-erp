/**
 * Payroll cost per branch and month, shared by the ledger and the labour KPIs so both show the
 * same figure. An approved or paid run (Phase 5A) is the real cost; a month (or branch) without
 * one gets an estimate from active employees' basic + allowances, which the real run replaces
 * as soon as it is approved. Every read is defensive: 5A's data may be partial or missing.
 */
import type { MockDb } from '../db'
import { addDays, daysBetween, eachDay } from './facts'

/** A finite number or 0. */
export const amount = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)

export const monthEnd = (month: string) =>
  addDays(`${addDays(`${month}-28`, 5).slice(0, 7)}-01`, -1)
export const daysInMonth = (month: string) => daysBetween(`${month}-01`, monthEnd(month))
export const nextMonth = (month: string) => addDays(`${month}-28`, 5).slice(0, 7)

/** Approved or paid runs only: drafts are not a cost yet. */
export function postedRuns(db: MockDb) {
  const runs: unknown = db.people?.payrollRuns
  return (Array.isArray(runs) ? (runs as NonNullable<MockDb['people']>['payrollRuns']) : []).filter(
    (r) => r.status === 'approved' || r.status === 'paid',
  )
}

type Line = NonNullable<MockDb['people']>['payrollRuns'][number]['lines'][number]

/** The salaries expense a run line posts: gross − tips − deductions other than advances. */
export const lineExpense = (l: Line) => {
  const advance = amount(l.deductions?.advance)
  return amount(l.gross) - amount(l.tips) - (amount(l.totalDeductions) - advance)
}

/** month → branch → salaries expense from approved / paid runs. */
export function runCostsByMonth(db: MockDb) {
  const out = new Map<string, Map<string, number>>()
  for (const run of postedRuns(db)) {
    const lines: unknown = run.lines
    if (!run.period || !Array.isArray(lines)) continue
    let byBranch = out.get(run.period)
    if (!byBranch) out.set(run.period, (byBranch = new Map()))
    for (const l of lines as Line[]) {
      if (!l.branchId) continue
      byBranch.set(l.branchId, (byBranch.get(l.branchId) ?? 0) + lineExpense(l))
    }
  }
  return out
}

/** branch → monthly basic + allowances of employees on the payroll in that month. */
export function estimatedMonthly(db: MockDb, month: string) {
  const out = new Map<string, number>()
  const employees: unknown = db.people?.employees
  if (!Array.isArray(employees)) return out
  const end = monthEnd(month)
  for (const e of employees as NonNullable<MockDb['people']>['employees']) {
    if (!e?.branchId || e.status === 'terminated' || e.status === 'suspended') continue
    if (e.hireDate && e.hireDate > end) continue
    const s = e.salary
    const total =
      amount(s?.basic) +
      amount(s?.housing) +
      amount(s?.transport) +
      amount(s?.food) +
      amount(s?.other)
    if (total > 0) out.set(e.branchId, (out.get(e.branchId) ?? 0) + total)
  }
  return out
}

export interface MonthPayroll {
  /** branch → monthly cost (real run, or the estimate where the branch has none) */
  byBranch: Map<string, number>
  /** branches whose figure is an estimate */
  estimated: Set<string>
}

/** Real run cost per branch, falling back to the estimate for branches without a posted run. */
export function monthlyPayroll(
  db: MockDb,
  month: string,
  real = runCostsByMonth(db),
): MonthPayroll {
  const byBranch = new Map(real.get(month) ?? [])
  const estimated = new Set<string>()
  for (const [b, v] of estimatedMonthly(db, month))
    if (!byBranch.has(b)) {
      byBranch.set(b, v)
      estimated.add(b)
    }
  return { byBranch, estimated }
}

/** Daily labour cost (monthly cost spread evenly over the month); null without any payroll data. */
export function labourByDay(db: MockDb, from: string, to: string, branchIds: string[] | null) {
  const real = runCostsByMonth(db)
  const months = new Map<string, MonthPayroll>()
  const days = new Map<string, number>()
  let any = false
  let estimated = false
  for (const d of eachDay(from, to)) {
    const month = d.slice(0, 7)
    let mp = months.get(month)
    if (!mp) months.set(month, (mp = monthlyPayroll(db, month, real)))
    let total = 0
    for (const [b, v] of mp.byBranch) {
      if (branchIds && !branchIds.includes(b)) continue
      any = true
      total += v
      if (mp.estimated.has(b)) estimated = true
    }
    days.set(d, total / daysInMonth(month))
  }
  return any ? { days, estimated } : null
}
