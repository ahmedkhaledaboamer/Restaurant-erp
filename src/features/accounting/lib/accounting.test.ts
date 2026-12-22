import { describe, expect, it } from 'vitest'
import { journalFormSchema, type Account } from '../schemas/accounting.schema'
import { isBalanced, journalTotals, signedBalance, withRounding } from './journal'
import { buildBalanceSheet, buildPnl, buildTrialBalance, type AccountTotals } from './statements'

const acc = (
  code: string,
  type: Account['type'],
  parentId: string | null = null,
  isGroup = false,
): Account => ({
  id: `a${code}`,
  code,
  nameEn: code,
  nameAr: code,
  type,
  parentId,
  isGroup,
  system: true,
  active: true,
  cashKind: null,
  description: '',
})

const CHART: Account[] = [
  acc('1000', 'asset', null, true),
  acc('1110', 'asset', 'a1000'),
  acc('1300', 'asset', 'a1000'),
  acc('2100', 'liability'),
  acc('2200', 'liability'),
  acc('3100', 'equity'),
  acc('4000', 'income', null, true),
  acc('4100', 'income', 'a4000'),
  acc('4150', 'income', 'a4000'),
  acc('4200', 'income', 'a4000'),
  acc('5000', 'expense', null, true),
  acc('5100', 'expense', 'a5000'),
  acc('6000', 'expense', null, true),
  acc('6200', 'expense', 'a6000'),
  acc('6250', 'expense', 'a6000'),
]

const totals = (entries: Record<string, [number, number]>) =>
  new Map<string, AccountTotals>(
    Object.entries(entries).map(([code, [debit, credit]]) => [`a${code}`, { debit, credit }]),
  )

describe('journal entry balancing', () => {
  it('sums in fils, so floating-point noise never unbalances an entry', () => {
    const lines = [
      { debit: 0.1, credit: 0 },
      { debit: 0.2, credit: 0 },
      { debit: 0, credit: 0.3 },
    ]
    expect(journalTotals(lines)).toEqual({ debit: 0.3, credit: 0.3, difference: 0 })
    expect(isBalanced(lines)).toBe(true)
    expect(isBalanced([{ debit: 0, credit: 0 }])).toBe(false)
    expect(
      isBalanced([
        { debit: 100, credit: 0 },
        { debit: 0, credit: 99.99 },
      ]),
    ).toBe(false)
  })

  it('validates the manual entry form: one side per line and equal totals', () => {
    const base = { date: '2026-12-01', memo: 'Accrue rent', branchId: null }
    const ok = journalFormSchema.safeParse({
      ...base,
      lines: [
        { accountId: 'a6200', debit: 1000, credit: 0, memo: '' },
        { accountId: 'a2100', debit: 0, credit: 1000, memo: '' },
      ],
    })
    expect(ok.success).toBe(true)
    const unbalanced = journalFormSchema.safeParse({
      ...base,
      lines: [
        { accountId: 'a6200', debit: 1000, credit: 0, memo: '' },
        { accountId: 'a2100', debit: 0, credit: 900, memo: '' },
      ],
    })
    expect(unbalanced.success).toBe(false)
    expect(unbalanced.error?.issues.map((i) => i.message)).toContain('validation.journalUnbalanced')
    const bothSides = journalFormSchema.safeParse({
      ...base,
      lines: [
        { accountId: 'a6200', debit: 50, credit: 50, memo: '' },
        { accountId: 'a2100', debit: 0, credit: 0, memo: '' },
      ],
    })
    expect(bothSides.error?.issues.map((i) => i.message)).toContain('validation.journalLineSide')
  })

  it('adds a rounding line only when needed', () => {
    const make = (debit: number, credit: number) => ({ debit, credit })
    expect(withRounding([make(10, 0), make(0, 10)], make)).toHaveLength(2)
    const fixed = withRounding([make(10.01, 0), make(0, 10)], make)
    expect(fixed.at(-1)).toEqual({ debit: 0, credit: 0.01 })
    expect(signedBalance('income', 10, 110)).toBe(100)
    expect(signedBalance('asset', 10, 110)).toBe(-100)
  })
})

describe('profit and loss', () => {
  const period = { from: '2026-12-01', to: '2026-12-31' }
  const current = totals({
    '4100': [0, 10_000], // sales
    '4150': [500, 0], // discounts (contra revenue)
    '4200': [0, 1_000], // service charge
    '5100': [3_150, 0], // food cost
    '6200': [2_000, 0], // rent
    '6250': [849.99, 0], // utilities
  })
  const previous = totals({ '4100': [0, 8_000], '5100': [2_400, 0], '6200': [2_000, 0] })
  const pnl = buildPnl(CHART, current, previous, period, { from: '2026-11-01', to: '2026-11-30' })

  it('totals revenue, cost of sales, gross and net profit', () => {
    expect(pnl.revenue.amount).toBe(10_500)
    expect(pnl.costOfSales.amount).toBe(3_150)
    expect(pnl.grossProfit.amount).toBe(7_350)
    expect(pnl.expenses.amount).toBe(2_849.99)
    expect(pnl.netProfit.amount).toBe(4_500.01)
  })

  it('carries the comparison period through every total', () => {
    expect(pnl.revenue.compare).toBe(8_000)
    expect(pnl.grossProfit.compare).toBe(5_600)
    expect(pnl.netProfit.compare).toBe(3_600)
  })

  it('shows accounts under their headings and drops empty ones', () => {
    expect(pnl.revenue.children.map((r) => r.code)).toEqual(['4100', '4150', '4200'])
    expect(pnl.revenue.children.find((r) => r.code === '4150')!.amount).toBe(-500)
    expect(pnl.expenses.children.map((r) => r.code)).toEqual(['6200', '6250'])
  })
})

describe('balance sheet and trial balance', () => {
  // Capital 5 000 in cash; sold 1 050 cash (VAT 50); bought stock 400 on credit
  const cumulative = totals({
    '1110': [6_050, 0],
    '1300': [400, 0],
    '2100': [0, 400],
    '2200': [0, 50],
    '3100': [0, 5_000],
    '4100': [0, 1_000],
  })

  it('balances, with unclosed earnings inside equity', () => {
    const bs = buildBalanceSheet(CHART, cumulative, null, '2026-12-31', null)
    expect(bs.assets.amount).toBe(6_450)
    expect(bs.liabilities.amount).toBe(450)
    expect(bs.equity.amount).toBe(6_000)
    expect(bs.difference).toBe(0)
  })

  it('has equal debit and credit totals', () => {
    const tb = buildTrialBalance(CHART, new Map(), cumulative, {
      from: '2026-12-01',
      to: '2026-12-31',
    })
    expect(tb.totals.closingDebit).toBe(6_450)
    expect(tb.totals.closingCredit).toBe(6_450)
    expect(tb.rows).toHaveLength(6)
  })
})
