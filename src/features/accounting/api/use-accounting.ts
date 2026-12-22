import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { accountingApi, type FinanceRange, type StatementParams } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type {
  AccountFormValues,
  CompareTo,
  DepositFormValues,
  JournalPayload,
  SettlementReceiveValues,
  TransferFormValues,
} from '../schemas/accounting.schema'
import { financeKeys, useInvalidateFinance } from './finance-keys'

/* Chart of accounts */

export function useAccounts(params: { asOf?: string; branchId?: string | null } = {}) {
  return useQuery({
    queryKey: [...financeKeys.accounts, params],
    queryFn: ({ signal }) => accountingApi.accounts(params, signal),
    placeholderData: keepPreviousData,
  })
}

export function useSaveAccount() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: ({ id, values }: { id: string | null; values: AccountFormValues }) =>
      id ? accountingApi.updateAccount(id, values) : accountingApi.createAccount(values),
    onSuccess: invalidate,
  })
}

export function useDeleteAccount() {
  const invalidate = useInvalidateFinance()
  return useMutation({ mutationFn: accountingApi.deleteAccount, onSuccess: invalidate })
}

/* Journal */

export function useJournals(query: ListQuery) {
  return useQuery({
    queryKey: [...financeKeys.journals, 'list', query],
    queryFn: ({ signal }) => accountingApi.journals(query, signal),
    placeholderData: keepPreviousData,
  })
}

export const fetchAllJournals = (query: ListQuery) =>
  accountingApi.journals({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export function useJournal(id: string | null) {
  return useQuery({
    queryKey: [...financeKeys.journals, 'detail', id],
    queryFn: ({ signal }) => accountingApi.journal(id!, signal),
    enabled: Boolean(id),
  })
}

export function useCreateJournal() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: (payload: JournalPayload) => accountingApi.createJournal(payload),
    onSuccess: invalidate,
  })
}

export function useReverseJournal() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: ({ id, date }: { id: string; date: string }) =>
      accountingApi.reverseJournal(id, date),
    onSuccess: invalidate,
  })
}

/* Cash, bank and settlements */

export function useCashBank(branchId?: string | null) {
  return useQuery({
    queryKey: [...financeKeys.cash, branchId ?? null],
    queryFn: ({ signal }) => accountingApi.cashBank(branchId, signal),
  })
}

export function useDeposit() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: (values: DepositFormValues) => accountingApi.deposit(values),
    onSuccess: invalidate,
  })
}

export function useTransfer() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: (values: TransferFormValues) => accountingApi.transfer(values),
    onSuccess: invalidate,
  })
}

export function useSettlements(query: ListQuery) {
  return useQuery({
    queryKey: [...financeKeys.settlements, 'list', query],
    queryFn: ({ signal }) => accountingApi.settlements(query, signal),
    placeholderData: keepPreviousData,
  })
}

export const fetchAllSettlements = (query: ListQuery) =>
  accountingApi.settlements({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export function useSettlementSummary(branchId?: string | null) {
  return useQuery({
    queryKey: [...financeKeys.settlements, 'summary', branchId ?? null],
    queryFn: ({ signal }) => accountingApi.settlementSummary(branchId, signal),
  })
}

export function useReceiveSettlement() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: SettlementReceiveValues }) =>
      accountingApi.receiveSettlement(id, values),
    onSuccess: invalidate,
  })
}

/* Statements */

export function usePnl(params: StatementParams) {
  return useQuery({
    queryKey: [...financeKeys.statements, 'pnl', params],
    queryFn: ({ signal }) => accountingApi.pnl(params, signal),
    placeholderData: keepPreviousData,
  })
}

export function useBalanceSheet(params: { asOf: string; compare?: CompareTo }) {
  return useQuery({
    queryKey: [...financeKeys.statements, 'balance', params],
    queryFn: ({ signal }) => accountingApi.balanceSheet(params, signal),
    placeholderData: keepPreviousData,
  })
}

export function useTrialBalance(params: FinanceRange) {
  return useQuery({
    queryKey: [...financeKeys.statements, 'trial', params],
    queryFn: ({ signal }) => accountingApi.trialBalance(params, signal),
    placeholderData: keepPreviousData,
  })
}

export function useLedger(
  params: (FinanceRange & { accountId: string; page?: number; pageSize?: number }) | null,
) {
  return useQuery({
    queryKey: [...financeKeys.statements, 'ledger', params],
    queryFn: ({ signal }) => accountingApi.ledger(params!, signal),
    enabled: Boolean(params?.accountId),
    placeholderData: keepPreviousData,
  })
}
