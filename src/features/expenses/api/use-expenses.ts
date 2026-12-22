import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { financeKeys, useInvalidateFinance } from '@/features/accounting/api/finance-keys'
import { expensesApi, type FinanceRange } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type { ExpensePayload, RecurringPayload } from '../schemas/expense.schema'

export function useExpenses(query: ListQuery) {
  return useQuery({
    queryKey: [...financeKeys.expenses, 'list', query],
    queryFn: ({ signal }) => expensesApi.list(query, signal),
    placeholderData: keepPreviousData,
  })
}

export const fetchAllExpenses = (query: ListQuery) =>
  expensesApi.list({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export function useExpenseSummary(range: FinanceRange) {
  return useQuery({
    queryKey: [...financeKeys.expenses, 'summary', range],
    queryFn: ({ signal }) => expensesApi.summary(range, signal),
    placeholderData: keepPreviousData,
  })
}

export function useRecurringExpenses() {
  return useQuery({
    queryKey: financeKeys.recurring,
    queryFn: () => expensesApi.recurring(),
  })
}

export function useSaveExpense() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string | null; payload: ExpensePayload }) =>
      id ? expensesApi.update(id, payload) : expensesApi.create(payload),
    onSuccess: invalidate,
  })
}

export function useDeleteExpense() {
  const invalidate = useInvalidateFinance()
  return useMutation({ mutationFn: expensesApi.remove, onSuccess: invalidate })
}

export function useSaveRecurring() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string | null; payload: RecurringPayload }) =>
      id ? expensesApi.updateRecurring(id, payload) : expensesApi.createRecurring(payload),
    onSuccess: invalidate,
  })
}

export function useDeleteRecurring() {
  const invalidate = useInvalidateFinance()
  return useMutation({ mutationFn: expensesApi.removeRecurring, onSuccess: invalidate })
}

export function useRunRecurring() {
  const invalidate = useInvalidateFinance()
  return useMutation({ mutationFn: expensesApi.runRecurring, onSuccess: invalidate })
}
