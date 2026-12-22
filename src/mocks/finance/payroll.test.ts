import { describe, expect, it } from 'vitest'
import type { MockDb } from '../db'
import { daysInMonth, estimatedMonthly, labourByDay, lineExpense, monthlyPayroll } from './payroll'

const salary = (basic: number, housing = 0) => ({ basic, housing, transport: 0, food: 0, other: 0 })
const employee = (id: string, branchId: string, s: ReturnType<typeof salary>, extra = {}) => ({
  id,
  branchId,
  status: 'active',
  hireDate: '2025-01-01',
  salary: s,
  ...extra,
})
const line = (branchId: string, gross: number, tips = 0, advance = 0, totalDeductions = 0) => ({
  employeeId: `e_${branchId}`,
  branchId,
  gross,
  tips,
  net: gross - totalDeductions,
  totalDeductions,
  deductions: { advance },
})

function fakeDb(people: Record<string, unknown> | undefined): MockDb {
  return { people } as unknown as MockDb
}

const db = fakeDb({
  employees: [
    employee('a', 'b1', salary(4000, 1000)),
    employee('b', 'b1', salary(3000)),
    employee('c', 'b2', salary(5000)),
    employee('d', 'b2', salary(9000), { status: 'terminated' }),
    employee('e', 'b2', salary(9000), { status: 'suspended' }),
    employee('f', 'b2', salary(9000), { hireDate: '2026-12-15' }),
  ],
  payrollRuns: [
    { id: 'r1', period: '2026-11', status: 'paid', lines: [line('b1', 8500, 500, 200, 300)] },
    { id: 'r2', period: '2026-12', status: 'draft', lines: [line('b1', 99_999)] },
  ],
})

describe('payroll cost', () => {
  it('expenses gross less tips and deductions other than advances', () => {
    expect(lineExpense(line('b1', 8500, 500, 200, 300) as never)).toBe(8500 - 500 - 100)
  })

  it('estimates from basic + allowances of employees on the payroll that month', () => {
    const nov = estimatedMonthly(db, '2026-11')
    expect(nov.get('b1')).toBe(8000)
    // terminated and suspended staff are excluded, and so is anyone hired after the month
    expect(nov.get('b2')).toBe(5000)
    expect(estimatedMonthly(db, '2026-12').get('b2')).toBe(14_000)
  })

  it('uses the posted run where there is one and estimates only the other branches', () => {
    const nov = monthlyPayroll(db, '2026-11')
    expect(nov.byBranch.get('b1')).toBe(7900)
    expect(nov.estimated.has('b1')).toBe(false)
    expect(nov.byBranch.get('b2')).toBe(5000)
    expect(nov.estimated.has('b2')).toBe(true)
    // a draft run is not a cost yet: December is fully estimated
    const dec = monthlyPayroll(db, '2026-12')
    expect(dec.byBranch.get('b1')).toBe(8000)
    expect(dec.estimated.has('b1')).toBe(true)
  })

  it('spreads the monthly cost over the days of the month, per branch filter', () => {
    const r = labourByDay(db, '2026-11-01', '2026-11-30', ['b1'])!
    const total = [...r.days.values()].reduce((s, v) => s + v, 0)
    expect(total).toBeCloseTo(7900, 6)
    expect(r.estimated).toBe(false)
    const dec = labourByDay(db, '2026-12-01', '2026-12-10', null)!
    const decTotal = [...dec.days.values()].reduce((s, v) => s + v, 0)
    expect(decTotal).toBeCloseTo(((8000 + 14_000) * 10) / daysInMonth('2026-12'), 6)
    expect(dec.estimated).toBe(true)
  })

  it('returns no labour data when the people module has none', () => {
    expect(labourByDay(fakeDb(undefined), '2026-11-01', '2026-11-30', null)).toBeNull()
    expect(
      labourByDay(fakeDb({ employees: [], payrollRuns: [] }), '2026-11-01', '2026-11-02', null),
    ).toBeNull()
  })
})
