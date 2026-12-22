import type {
  Account,
  AccountFormValues,
  AccountRow,
  BalanceSheet,
  CashBankOverview,
  CompareTo,
  DepositFormValues,
  JournalDetail,
  JournalPayload,
  JournalRow,
  LedgerPage,
  PnlReport,
  SettlementReceiveValues,
  SettlementRow,
  TransferFormValues,
  TrialBalance,
} from '@/features/accounting/schemas/accounting.schema'
import type {
  ExpensePayload,
  ExpenseRow,
  ExpenseSummary,
  RecurringExpense,
  RecurringPayload,
} from '@/features/expenses/schemas/expense.schema'
import type {
  VatDocument,
  VatPeriod,
  VatSettings,
  VatSettingsValues,
  VatSummary,
} from '@/features/vat/schemas/vat.schema'
import { http } from '../client'
import { serializeListQuery, toSearchParams } from '../query-string'
import type { ListQuery, Paginated } from '../types'

export interface FinanceRange {
  from: string
  to: string
  branchId?: string | null
}

export interface StatementParams extends FinanceRange {
  compare?: CompareTo
}

export interface SettlementSummary {
  pending: { count: number; expected: number }
  short: { count: number; difference: number }
  over: { count: number; difference: number }
  matched: { count: number }
  commission: number
}

export interface DepositResult {
  id: string
  number: string
  amount: number
  date: string
}

const range = (p: FinanceRange) => toSearchParams({ from: p.from, to: p.to, branchId: p.branchId })

const withRange = (query: ListQuery, r: { from: string; to: string }) => {
  const params = serializeListQuery(query)
  params.set('from', r.from)
  params.set('to', r.to)
  return params
}

export const expensesApi = {
  list: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<ExpenseRow>>('/finance/expenses', {
      params: serializeListQuery(query),
      signal,
    }),
  summary: (p: FinanceRange, signal?: AbortSignal) =>
    http.get<ExpenseSummary>('/finance/expenses/summary', { params: range(p), signal }),
  create: (payload: ExpensePayload) => http.post<ExpenseRow>('/finance/expenses', payload),
  update: (id: string, payload: ExpensePayload) =>
    http.patch<ExpenseRow>(`/finance/expenses/${id}`, payload),
  remove: (id: string) => http.delete<void>(`/finance/expenses/${id}`),
  recurring: () => http.get<RecurringExpense[]>('/finance/recurring-expenses'),
  createRecurring: (payload: RecurringPayload) =>
    http.post<RecurringExpense>('/finance/recurring-expenses', payload),
  updateRecurring: (id: string, payload: RecurringPayload) =>
    http.patch<RecurringExpense>(`/finance/recurring-expenses/${id}`, payload),
  removeRecurring: (id: string) => http.delete<void>(`/finance/recurring-expenses/${id}`),
  runRecurring: () =>
    http.post<{ created: number; total: number }>('/finance/recurring-expenses/run'),
}

export const accountingApi = {
  accounts: (p: { asOf?: string; branchId?: string | null } = {}, signal?: AbortSignal) =>
    http.get<AccountRow[]>('/finance/accounts', { params: toSearchParams(p), signal }),
  createAccount: (values: AccountFormValues) => http.post<Account>('/finance/accounts', values),
  updateAccount: (id: string, values: AccountFormValues) =>
    http.patch<Account>(`/finance/accounts/${id}`, values),
  deleteAccount: (id: string) => http.delete<void>(`/finance/accounts/${id}`),

  journals: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<JournalRow>>('/finance/journals', {
      params: serializeListQuery(query),
      signal,
    }),
  journal: (id: string, signal?: AbortSignal) =>
    http.get<JournalDetail>(`/finance/journals/${id}`, { signal }),
  createJournal: (payload: JournalPayload) =>
    http.post<JournalDetail>('/finance/journals', payload),
  reverseJournal: (id: string, date: string) =>
    http.post<JournalDetail>(`/finance/journals/${id}/reverse`, { date }),

  cashBank: (branchId?: string | null, signal?: AbortSignal) =>
    http.get<CashBankOverview>('/finance/cash-bank', {
      params: toSearchParams({ branchId }),
      signal,
    }),
  deposit: (values: DepositFormValues) => http.post<DepositResult>('/finance/deposits', values),
  transfer: (values: TransferFormValues) =>
    http.post<{ id: string; number: string }>('/finance/transfers', values),

  settlements: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<SettlementRow>>('/finance/settlements', {
      params: serializeListQuery(query),
      signal,
    }),
  settlementSummary: (branchId?: string | null, signal?: AbortSignal) =>
    http.get<SettlementSummary>('/finance/settlements/summary', {
      params: toSearchParams({ branchId }),
      signal,
    }),
  receiveSettlement: (id: string, values: SettlementReceiveValues) =>
    http.post<SettlementRow>(`/finance/settlements/${id}/receive`, values),

  pnl: (p: StatementParams, signal?: AbortSignal) =>
    http.get<PnlReport>('/finance/statements/pnl', {
      params: toSearchParams({ ...p, compare: p.compare }),
      signal,
    }),
  balanceSheet: (p: { asOf: string; compare?: CompareTo }, signal?: AbortSignal) =>
    http.get<BalanceSheet>('/finance/statements/balance-sheet', {
      params: toSearchParams({ asOf: p.asOf, compare: p.compare }),
      signal,
    }),
  trialBalance: (p: FinanceRange, signal?: AbortSignal) =>
    http.get<TrialBalance>('/finance/statements/trial-balance', { params: range(p), signal }),
  ledger: (
    p: FinanceRange & { accountId: string; page?: number; pageSize?: number },
    signal?: AbortSignal,
  ) =>
    http.get<LedgerPage>('/finance/ledger', {
      params: toSearchParams({ ...p }),
      signal,
    }),
}

export const vatApi = {
  settings: (signal?: AbortSignal) => http.get<VatSettings>('/finance/vat/settings', { signal }),
  updateSettings: (values: VatSettingsValues) =>
    http.put<VatSettings>('/finance/vat/settings', values),
  periods: (signal?: AbortSignal) => http.get<VatPeriod[]>('/finance/vat/periods', { signal }),
  summary: (p: FinanceRange, signal?: AbortSignal) =>
    http.get<VatSummary>('/finance/vat/summary', { params: range(p), signal }),
  documents: (query: ListQuery, r: { from: string; to: string }, signal?: AbortSignal) =>
    http.get<Paginated<VatDocument>>('/finance/vat/documents', {
      params: withRange(query, r),
      signal,
    }),
  file: (key: string) => http.post<VatPeriod>(`/finance/vat/periods/${key}/file`),
}
