import { z } from 'zod'
import { AGGREGATORS, type Aggregator } from '@/features/orders/schemas/order.schema'
import { journalTotals } from '../lib/journal'

/* ─── Chart of accounts ─────────────────────────────────────────────────── */

export const ACCOUNT_TYPES = ['asset', 'liability', 'equity', 'income', 'expense'] as const
export type AccountType = (typeof ACCOUNT_TYPES)[number]

/** Accounts that hold money: they appear on the Cash & bank screen. */
export const CASH_KINDS = ['cash', 'bank', 'clearing'] as const
export type CashKind = (typeof CASH_KINDS)[number]

export const accountSchema = z.object({
  id: z.string(),
  /** 4 digits; the first one is the type (1 assets … 6 operating expenses) */
  code: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  type: z.enum(ACCOUNT_TYPES),
  parentId: z.string().nullable(),
  /** Headings group other accounts and never take postings */
  isGroup: z.boolean(),
  /** Used by automatic postings: cannot be deleted, type cannot change */
  system: z.boolean(),
  active: z.boolean(),
  cashKind: z.enum(CASH_KINDS).nullable(),
  description: z.string(),
})
export type Account = z.infer<typeof accountSchema>

export interface AccountRow extends Account {
  depth: number
  /** In the account's normal direction (debit for assets and expenses) */
  balance: number
  /** Has postings (cannot be deleted) */
  used: boolean
}

export const accountFormSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'validation.accountCode'),
  nameEn: z.string().trim().min(2, 'validation.minChars2').max(80),
  nameAr: z.string().trim().min(2, 'validation.minChars2').max(80),
  type: z.enum(ACCOUNT_TYPES),
  parentId: z.string().nullable(),
  isGroup: z.boolean(),
  active: z.boolean(),
  cashKind: z.enum(CASH_KINDS).nullable(),
  description: z.string().trim().max(200),
})
export type AccountFormValues = z.infer<typeof accountFormSchema>

/* ─── Journal entries ───────────────────────────────────────────────────── */

export const JOURNAL_SOURCES = [
  'manual',
  'opening',
  'sales',
  'refund',
  'cardSettlement',
  'cashDeposit',
  'aggregatorSettlement',
  'cogs',
  'stock',
  'supplierInvoice',
  'supplierPayment',
  'supplierReturn',
  'expense',
  'payroll',
  'payrollEstimate',
  'depreciation',
  'transfer',
  'reversal',
] as const
export type JournalSource = (typeof JOURNAL_SOURCES)[number]

export const journalLineSchema = z.object({
  accountId: z.string(),
  debit: z.number().min(0),
  credit: z.number().min(0),
  branchId: z.string().nullable(),
  memo: z.string(),
})
export type JournalLine = z.infer<typeof journalLineSchema>

export const journalEntrySchema = z.object({
  id: z.string(),
  number: z.string(),
  /** yyyy-MM-dd (Asia/Dubai) */
  date: z.string(),
  memo: z.string(),
  source: z.enum(JOURNAL_SOURCES),
  reference: z.object({ kind: z.string(), id: z.string(), label: z.string() }).nullable(),
  branchId: z.string().nullable(),
  lines: z.array(journalLineSchema),
  createdBy: z.string().nullable(),
  createdAt: z.string(),
  /** Generated from sales, purchases, payroll, expenses… — change the source document instead */
  readOnly: z.boolean(),
  reversedBy: z.string().nullable(),
  reverses: z.string().nullable(),
})
export type JournalEntry = z.infer<typeof journalEntrySchema>

export interface JournalRow extends Omit<JournalEntry, 'lines'> {
  total: number
  lineCount: number
}

export interface JournalDetail extends JournalEntry {
  total: number
  accounts: Record<string, { code: string; nameEn: string; nameAr: string }>
}

const formLine = z.object({
  accountId: z.string().min(1, 'validation.required'),
  debit: z.coerce.number().min(0, 'validation.min0'),
  credit: z.coerce.number().min(0, 'validation.min0'),
  memo: z.string().trim().max(120),
})

export const journalFormSchema = z
  .object({
    date: z.string().min(1, 'validation.required'),
    memo: z.string().trim().min(2, 'validation.minChars2').max(200),
    branchId: z.string().nullable(),
    lines: z.array(formLine).min(2, 'validation.journalMinLines'),
  })
  .superRefine((value, ctx) => {
    value.lines.forEach((line, i) => {
      const sides = Number(line.debit > 0) + Number(line.credit > 0)
      if (sides !== 1)
        ctx.addIssue({
          code: 'custom',
          path: ['lines', i, 'debit'],
          message: 'validation.journalLineSide',
        })
    })
    const totals = journalTotals(value.lines)
    if (totals.difference !== 0)
      ctx.addIssue({ code: 'custom', path: ['lines'], message: 'validation.journalUnbalanced' })
  })
export type JournalFormValues = z.input<typeof journalFormSchema>
export type JournalPayload = z.output<typeof journalFormSchema>

/* ─── Cash & bank ───────────────────────────────────────────────────────── */

export interface CashAccountRow {
  accountId: string
  code: string
  nameEn: string
  nameAr: string
  cashKind: CashKind
  balance: number
  /** Cash on hand is kept per branch */
  byBranch: { branchId: string; balance: number }[]
  lastMovement: string | null
}

export interface UndepositedShift {
  shiftId: string
  number: string
  branchId: string
  cashierName: string
  closedAt: string
  /** Cash counted at closing, less the opening float that stays in the drawer */
  amount: number
}

export interface CashBankOverview {
  accounts: CashAccountRow[]
  undeposited: UndepositedShift[]
}

export const depositFormSchema = z.object({
  shiftIds: z.array(z.string()).min(1, 'validation.selectShift'),
  accountId: z.string().min(1, 'validation.required'),
  date: z.string().min(1, 'validation.required'),
  reference: z.string().trim().max(40),
})
export type DepositFormValues = z.infer<typeof depositFormSchema>

export const transferFormSchema = z
  .object({
    fromAccountId: z.string().min(1, 'validation.required'),
    toAccountId: z.string().min(1, 'validation.required'),
    branchId: z.string().nullable(),
    amount: z.coerce.number().positive('validation.positive'),
    date: z.string().min(1, 'validation.required'),
    memo: z.string().trim().max(120),
  })
  .refine((v) => v.fromAccountId !== v.toAccountId, {
    path: ['toAccountId'],
    message: 'validation.sameAccount',
  })
export type TransferFormValues = z.input<typeof transferFormSchema>

/* ─── Aggregator settlements ────────────────────────────────────────────── */

export const SETTLEMENT_STATUSES = ['pending', 'matched', 'short', 'over'] as const
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number]

export interface SettlementRow {
  id: string
  aggregator: Aggregator
  branchId: string
  /** Sales week, yyyy-MM-dd inclusive */
  from: string
  to: string
  orders: number
  /** What guests paid through the platform (incl. VAT) */
  gross: number
  commissionRate: number
  commission: number
  expected: number
  received: number | null
  receivedAt: string | null
  reference: string
  /** received − expected */
  difference: number | null
  status: SettlementStatus
}

export const settlementReceiveSchema = z.object({
  amount: z.coerce.number().positive('validation.positive'),
  date: z.string().min(1, 'validation.required'),
  reference: z.string().trim().min(2, 'validation.minChars2').max(40),
})
export type SettlementReceiveValues = z.input<typeof settlementReceiveSchema>

export const aggregatorList: readonly Aggregator[] = AGGREGATORS

/* ─── Statements ────────────────────────────────────────────────────────── */

export const COMPARE_TO = ['previous', 'lastYear', 'none'] as const
export type CompareTo = (typeof COMPARE_TO)[number]

export interface StatementPeriod {
  from: string
  to: string
}

/** One row of a statement; groups carry their accounts as children (expandable). */
export interface StatementRow {
  key: string
  accountId: string | null
  code: string | null
  nameEn: string
  nameAr: string
  isGroup: boolean
  amount: number
  compare: number | null
  children: StatementRow[]
}

export interface PnlReport {
  period: StatementPeriod
  comparePeriod: StatementPeriod | null
  revenue: StatementRow
  costOfSales: StatementRow
  grossProfit: { amount: number; compare: number | null }
  expenses: StatementRow
  netProfit: { amount: number; compare: number | null }
}

export interface BalanceSheet {
  asOf: string
  compareAsOf: string | null
  assets: StatementRow
  liabilities: StatementRow
  equity: StatementRow
  /** Assets − liabilities − equity: 0 when the books balance */
  difference: number
}

export interface TrialBalanceRow {
  accountId: string
  code: string
  nameEn: string
  nameAr: string
  type: AccountType
  openingDebit: number
  openingCredit: number
  debit: number
  credit: number
  closingDebit: number
  closingCredit: number
}

export interface TrialBalance {
  period: StatementPeriod
  rows: TrialBalanceRow[]
  totals: Omit<TrialBalanceRow, 'accountId' | 'code' | 'nameEn' | 'nameAr' | 'type'>
}

export interface LedgerLine {
  id: string
  entryId: string
  number: string
  date: string
  source: JournalSource
  memo: string
  branchId: string | null
  debit: number
  credit: number
  /** Running balance in the account's normal direction */
  balance: number
}

export interface LedgerPage {
  data: LedgerLine[]
  meta: { total: number; page: number; pageSize: number; pageCount: number }
  account: Pick<Account, 'id' | 'code' | 'nameEn' | 'nameAr' | 'type'>
  opening: number
  closing: number
  totalDebit: number
  totalCredit: number
}

/* ─── Statements screen (URL search) ────────────────────────────────────── */

export const STATEMENT_REPORTS = ['pnl', 'balance', 'trial', 'ledger'] as const
export type StatementReport = (typeof STATEMENT_REPORTS)[number]

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const statementSearchSchema = z.object({
  report: z.enum(STATEMENT_REPORTS).catch('pnl'),
  from: isoDay.optional().catch(undefined),
  to: isoDay.optional().catch(undefined),
  asOf: isoDay.optional().catch(undefined),
  compare: z.enum(COMPARE_TO).optional().catch(undefined),
  accountId: z.string().optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().catch(undefined),
})
export type StatementSearch = z.infer<typeof statementSearchSchema>
