import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { financeKeys, useInvalidateFinance } from '@/features/accounting/api/finance-keys'
import { type FinanceRange, vatApi } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type { VatSettingsValues } from '../schemas/vat.schema'

export function useVatSettings() {
  return useQuery({
    queryKey: [...financeKeys.vat, 'settings'],
    queryFn: ({ signal }) => vatApi.settings(signal),
  })
}

export function useUpdateVatSettings() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: (values: VatSettingsValues) => vatApi.updateSettings(values),
    onSuccess: invalidate,
  })
}

export function useVatPeriods() {
  return useQuery({
    queryKey: [...financeKeys.vat, 'periods'],
    queryFn: ({ signal }) => vatApi.periods(signal),
  })
}

export function useVatSummary(range: FinanceRange | null) {
  return useQuery({
    queryKey: [...financeKeys.vat, 'summary', range],
    queryFn: ({ signal }) => vatApi.summary(range!, signal),
    enabled: Boolean(range),
    placeholderData: keepPreviousData,
  })
}

export function useVatDocuments(query: ListQuery, range: { from: string; to: string } | null) {
  return useQuery({
    queryKey: [...financeKeys.vat, 'documents', query, range],
    queryFn: ({ signal }) => vatApi.documents(query, range!, signal),
    enabled: Boolean(range),
    placeholderData: keepPreviousData,
  })
}

export const fetchAllVatDocuments = (query: ListQuery, range: { from: string; to: string }) =>
  vatApi.documents({ ...query, page: 1, pageSize: 10_000 }, range).then((r) => r.data)

export function useFileVatReturn() {
  const invalidate = useInvalidateFinance()
  return useMutation({ mutationFn: (key: string) => vatApi.file(key), onSuccess: invalidate })
}
