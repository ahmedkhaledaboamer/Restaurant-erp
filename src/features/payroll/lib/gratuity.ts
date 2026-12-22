import type { GratuityRules } from '../schemas/payroll.schema'
import { round2 } from './payroll'

const DAY = 86_400_000

export interface GratuityInput {
  basicSalary: number
  startDate: string
  endDate: string
  /** Unpaid leave days are excluded from service */
  unpaidLeaveDays?: number
}

export interface GratuityResult {
  eligible: boolean
  serviceDays: number
  serviceYears: number
  dailyWage: number
  firstFiveYearsDays: number
  afterFiveYearsDays: number
  amountBeforeCap: number
  cap: number
  amount: number
  capped: boolean
}

/**
 * End-of-service gratuity (UAE-style, configurable — confirm with an accountant):
 *  - daily wage = basic ÷ 30 (or basic × 12 ÷ 365)
 *  - first 5 years: `daysFirstFiveYears` per year, then `daysAfterFiveYears` per year
 *  - partial years count pro rata; nothing before `minServiceYears`
 *  - capped at `capYears` years of basic salary
 */
export function calculateGratuity(input: GratuityInput, rules: GratuityRules): GratuityResult {
  const start = new Date(`${input.startDate}T00:00:00Z`).getTime()
  const end = new Date(`${input.endDate}T00:00:00Z`).getTime()
  const serviceDays = Math.max(
    0,
    Math.round((end - start) / DAY) + 1 - Math.max(0, input.unpaidLeaveDays ?? 0),
  )
  const serviceYears = serviceDays / 365
  const dailyWage =
    rules.dailyWageBasis === 'basic365' ? (input.basicSalary * 12) / 365 : input.basicSalary / 30
  const eligible = serviceYears >= rules.minServiceYears && input.basicSalary > 0

  const firstYears = Math.min(serviceYears, 5)
  const laterYears = Math.max(0, serviceYears - 5)
  const firstFiveYearsDays = round2(firstYears * rules.daysFirstFiveYears)
  const afterFiveYearsDays = round2(laterYears * rules.daysAfterFiveYears)
  const amountBeforeCap = eligible
    ? round2((firstFiveYearsDays + afterFiveYearsDays) * dailyWage)
    : 0
  const cap = round2(input.basicSalary * 12 * rules.capYears)
  const amount = Math.min(amountBeforeCap, cap)
  return {
    eligible,
    serviceDays,
    serviceYears: round2(serviceYears),
    dailyWage: round2(dailyWage),
    firstFiveYearsDays,
    afterFiveYearsDays,
    amountBeforeCap,
    cap,
    amount,
    capped: amountBeforeCap > cap,
  }
}
