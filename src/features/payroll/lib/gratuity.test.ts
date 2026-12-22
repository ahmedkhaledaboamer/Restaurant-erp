import { describe, expect, it } from 'vitest'
import { DEFAULT_HR_RULES } from '../schemas/payroll.schema'
import { calculateGratuity } from './gratuity'

const rules = DEFAULT_HR_RULES.gratuity

describe('calculateGratuity', () => {
  it('is not due before the minimum service', () => {
    const r = calculateGratuity(
      { basicSalary: 6000, startDate: '2026-01-01', endDate: '2026-10-31' },
      rules,
    )
    expect(r.eligible).toBe(false)
    expect(r.amount).toBe(0)
  })

  it('pays 21 days of basic per year for the first five years', () => {
    // 3 years (1,095 days) → 63 days × (6000 / 30 = 200) = 12,600
    const r = calculateGratuity(
      { basicSalary: 6000, startDate: '2023-01-01', endDate: '2025-12-31' },
      rules,
    )
    expect(r.serviceDays).toBe(1096)
    expect(r.eligible).toBe(true)
    expect(r.dailyWage).toBe(200)
    expect(r.firstFiveYearsDays).toBeCloseTo(63.06, 2)
    expect(r.amount).toBeCloseTo(12_612, 0)
  })

  it('pays 30 days per year after five years', () => {
    // 2,556 days ≈ 7.0027 years: 5 × 21 + 2.0027 × 30 = 165.08 days × (3000 / 30 = 100)
    const r = calculateGratuity(
      { basicSalary: 3000, startDate: '2018-01-01', endDate: '2024-12-30' },
      rules,
    )
    expect(r.serviceDays).toBe(2556)
    expect(r.firstFiveYearsDays).toBe(105)
    expect(r.afterFiveYearsDays).toBeCloseTo(60.08, 2)
    expect(r.amount).toBe(16_508)
    expect(r.capped).toBe(false)
  })

  it('caps the total at two years of basic salary', () => {
    const r = calculateGratuity(
      { basicSalary: 1000, startDate: '1990-01-01', endDate: '2025-12-31' },
      rules,
    )
    expect(r.cap).toBe(24_000)
    expect(r.amount).toBe(24_000)
    expect(r.capped).toBe(true)
  })

  it('excludes unpaid leave and supports the 365-day wage basis', () => {
    const withLeave = calculateGratuity(
      { basicSalary: 3650, startDate: '2020-01-01', endDate: '2022-12-31', unpaidLeaveDays: 31 },
      { ...rules, dailyWageBasis: 'basic365' },
    )
    expect(withLeave.serviceDays).toBe(1096 - 31)
    expect(withLeave.dailyWage).toBe(120)
  })
})
