import { describe, expect, it } from 'vitest'
import type { Advance } from '../schemas/payroll.schema'
import {
  advanceInstalment,
  applyLinePatch,
  calculatePayrollLine,
  hourlyRate,
  payrollTotals,
  splitTips,
  type PayrollInput,
} from './payroll'

const employee: PayrollInput['employee'] = {
  id: 'emp_1',
  code: 'EMP-1001',
  name: 'Maria Santos',
  department: 'service',
  jobTitle: 'waiter',
  branchId: 'br_dxb01',
  iban: 'AE070331234567890123456',
  salary: { basic: 2400, housing: 600, transport: 300, food: 300, other: 0 },
}

const rules = { overtimeRate: 1.25, hoursPerDay: 8 }
const noAttendance = { absentDays: 0, deductibleLateMinutes: 0, lateMinutes: 0, overtimeMinutes: 0 }

const advance = (over: Partial<Advance> = {}): Advance => ({
  id: 'adv_1',
  employeeId: 'emp_1',
  employeeName: 'Maria Santos',
  type: 'loan',
  amount: 1000,
  instalments: 4,
  instalmentAmount: 250,
  startPeriod: '2026-10',
  paidInstalments: 0,
  remaining: 1000,
  status: 'active',
  reason: 'Rent',
  createdAt: '2026-09-10T10:00:00.000Z',
  approvedBy: null,
  ...over,
})

const base = (over: Partial<PayrollInput> = {}): PayrollInput => ({
  employee,
  attendance: noAttendance,
  rules,
  tips: 0,
  advances: [],
  period: '2026-11',
  ...over,
})

describe('calculatePayrollLine', () => {
  it('pays basic + allowances when attendance is clean', () => {
    const line = calculatePayrollLine(base())
    expect(line.gross).toBe(3600)
    expect(line.totalDeductions).toBe(0)
    expect(line.net).toBe(3600)
    expect(line.allowances).toEqual({ housing: 600, transport: 300, food: 300, other: 0 })
  })

  it('pays overtime at the overtime rate of the hourly basic', () => {
    // hourly = 2400 / 30 / 8 = 10 → 6h × 10 × 1.25 = 75
    expect(hourlyRate(2400, rules)).toBe(10)
    const line = calculatePayrollLine(
      base({ attendance: { ...noAttendance, overtimeMinutes: 360 } }),
    )
    expect(line.overtimeHours).toBe(6)
    expect(line.overtime).toBe(75)
    expect(line.gross).toBe(3675)
  })

  it('adds tips to gross', () => {
    const line = calculatePayrollLine(base({ tips: 123.456 }))
    expect(line.tips).toBe(123.46)
    expect(line.gross).toBe(3723.46)
  })

  it('deducts absence at the daily gross rate and late time at the hourly basic', () => {
    // daily gross = 3600 / 30 = 120 → 2 days = 240; late 90 min → 1.5h × 10 = 15
    const line = calculatePayrollLine(
      base({
        attendance: {
          absentDays: 2,
          deductibleLateMinutes: 90,
          lateMinutes: 120,
          overtimeMinutes: 0,
        },
      }),
    )
    expect(line.deductions.absence).toBe(240)
    expect(line.deductions.late).toBe(15)
    expect(line.lateMinutes).toBe(120)
    expect(line.net).toBe(3345)
  })

  it('deducts the instalment of active advances from their start month', () => {
    const before = calculatePayrollLine(base({ advances: [advance()], period: '2026-09' }))
    expect(before.deductions.advance).toBe(0)
    const line = calculatePayrollLine(base({ advances: [advance()] }))
    expect(line.deductions.advance).toBe(250)
    expect(line.advanceIds).toEqual(['adv_1'])
    expect(line.net).toBe(3350)
  })

  it('never deducts more than what is left on an advance, or for settled ones', () => {
    expect(advanceInstalment(advance({ remaining: 100 }), '2026-11')).toBe(100)
    expect(advanceInstalment(advance({ status: 'settled', remaining: 0 }), '2026-11')).toBe(0)
    expect(advanceInstalment(advance({ employeeId: 'other' }), '2026-11')).toBe(250)
    const line = calculatePayrollLine(base({ advances: [advance({ employeeId: 'other' })] }))
    expect(line.deductions.advance).toBe(0)
  })

  it('caps total deductions at gross so net is never negative', () => {
    const line = calculatePayrollLine(
      base({ attendance: { ...noAttendance, absentDays: 31 }, penalty: 500 }),
    )
    expect(line.totalDeductions).toBe(line.gross)
    expect(line.net).toBe(0)
  })

  it('recomputes net after a manual penalty', () => {
    const line = calculatePayrollLine(base())
    const patched = applyLinePatch(line, { penalty: 100, other: 50.5, note: 'Uniform' })
    expect(patched.deductions.penalty).toBe(100)
    expect(patched.deductions.other).toBe(50.5)
    expect(patched.net).toBe(3449.5)
    expect(patched.note).toBe('Uniform')
  })
})

describe('payrollTotals', () => {
  it('sums every line', () => {
    const a = calculatePayrollLine(base())
    const b = calculatePayrollLine(
      base({ tips: 10, attendance: { ...noAttendance, absentDays: 1 } }),
    )
    const totals = payrollTotals([a, b])
    expect(totals.employees).toBe(2)
    expect(totals.gross).toBe(7210)
    expect(totals.deductions).toBe(120)
    expect(totals.net).toBe(7090)
    expect(totals.allowances).toBe(2400)
  })
})

describe('splitTips', () => {
  it('splits by hours and the shares add up to the pool exactly', () => {
    const shares = splitTips(100, [
      { employeeId: 'a', hours: 10 },
      { employeeId: 'b', hours: 10 },
      { employeeId: 'c', hours: 10 },
    ])
    expect(shares).toEqual({ a: 33.33, b: 33.33, c: 33.34 })
    expect(Object.values(shares).reduce((s, v) => s + v, 0)).toBeCloseTo(100, 10)
  })

  it('skips employees without hours and returns nothing for an empty pool', () => {
    expect(
      splitTips(50, [
        { employeeId: 'a', hours: 0 },
        { employeeId: 'b', hours: 4 },
      ]),
    ).toEqual({ b: 50 })
    expect(splitTips(0, [{ employeeId: 'a', hours: 8 }])).toEqual({})
  })
})
