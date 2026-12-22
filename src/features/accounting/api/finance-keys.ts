/**
 * Query keys for expenses, accounting and VAT. Every finance figure comes from the same ledger,
 * so a write refreshes the whole `finance` tree plus the analytics and the audit log.
 */
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

export const financeKeys = {
  all: ['finance'] as const,
  expenses: ['finance', 'expenses'] as const,
  recurring: ['finance', 'recurring'] as const,
  accounts: ['finance', 'accounts'] as const,
  journals: ['finance', 'journals'] as const,
  cash: ['finance', 'cash-bank'] as const,
  settlements: ['finance', 'settlements'] as const,
  statements: ['finance', 'statements'] as const,
  vat: ['finance', 'vat'] as const,
}

export function invalidateFinance(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: financeKeys.all })
  void qc.invalidateQueries({ queryKey: ['analytics'] })
  void qc.invalidateQueries({ queryKey: ['audit'] })
}

export function useInvalidateFinance() {
  const qc = useQueryClient()
  return useCallback(() => invalidateFinance(qc), [qc])
}
