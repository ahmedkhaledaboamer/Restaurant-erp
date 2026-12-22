/** Records only the mock server keeps for finance (expenses, accounting, VAT, sales history). */
import type { Account, JournalEntry } from '@/features/accounting/schemas/accounting.schema'
import type { Expense, RecurringExpense } from '@/features/expenses/schemas/expense.schema'
import type { Aggregator } from '@/features/orders/schemas/order.schema'
import type { VatPeriodicity } from '@/features/vat/schemas/vat.schema'

/**
 * One branch-day of sales before the live order history starts (summaries only — individual
 * orders for three months would not fit in the browser). Short keys keep localStorage small.
 * Money incl. VAT unless noted.
 */
export interface SalesDayRec {
  /** yyyy-MM-dd */
  d: string
  /** branchId */
  b: string
  /** orders */
  o: number
  /** guests (covers) */
  g: number
  /** menu value sold, before discounts */
  gs: number
  /** discounts */
  ds: number
  /** service charge */
  sc: number
  /** delivery fees */
  df: number
  /** total charged = gs − ds + sc + df */
  t: number
  /** VAT inside t */
  v: number
  /** refunds */
  rf: number
  /** tips (on top of t) */
  tp: number
  /** value of voided items */
  vd: number
  /** [orders, total] for each POS_ORDER_TYPES entry */
  ch: number[]
  /** [orders, total] for each AGGREGATORS entry */
  ag: number[]
  /** cash, card, online (web) — aggregator orders are paid to the platform */
  pm: number[]
  /** average kitchen minutes and items prepared */
  pt: number
  pc: number
}

export interface DepositRec {
  id: string
  number: string
  date: string
  branchId: string
  shiftIds: string[]
  accountId: string
  amount: number
  reference: string
  by: string
  createdAt: string
}

export interface TransferRec {
  id: string
  number: string
  date: string
  fromAccountId: string
  toAccountId: string
  branchId: string | null
  amount: number
  memo: string
  by: string
  createdAt: string
}

export interface SettlementRec {
  id: string
  aggregator: Aggregator
  branchId: string
  from: string
  to: string
  received: number | null
  receivedAt: string | null
  reference: string
}

export interface FinanceDb {
  /** First day covered by the books; opening balances are dated the day before */
  startDate: string
  history: SalesDayRec[]
  /** Each branch's share of a day's sales per hour 0–23 (from its live orders); spreads history */
  hours: Record<string, number[]>
  accounts: Account[]
  /** Manual entries and reversals (automatic entries are derived from their documents) */
  journals: JournalEntry[]
  expenses: Expense[]
  recurring: RecurringExpense[]
  deposits: DepositRec[]
  transfers: TransferRec[]
  settlements: SettlementRec[]
  vat: { periodicity: VatPeriodicity; firstMonth: number; filed: Record<string, string> }
  /** Platform commission (share of what guests paid) */
  commission: Record<Aggregator, number>
  /** Card terminal and payment-gateway fees (share of the amount) */
  fees: { card: number; online: number }
  seq: Record<string, number>
}
