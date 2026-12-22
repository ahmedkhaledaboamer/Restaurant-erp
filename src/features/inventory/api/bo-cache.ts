/**
 * Query keys shared by the back-office screens. Stock, costs, supplier balances and alerts are
 * all derived from the same ledger, so a write refreshes every back-office cache (only the
 * queries on screen refetch; the rest are marked stale).
 */
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { toast } from 'sonner'
import { shopKeys } from '@/features/customer-menu/api/use-menu'
import { opsKeys } from '@/features/orders/api/ops-keys'
import { getErrorMessage } from '@/lib/errors'
import i18n from '@/lib/i18n'
import { isApiError } from '@/services/api'

export const boKeys = {
  menu: ['menu-admin'] as const,
  recipes: ['recipes'] as const,
  inventory: ['inventory'] as const,
  counts: ['stock-counts'] as const,
  waste: ['waste'] as const,
  suppliers: ['suppliers'] as const,
  purchasing: ['purchasing'] as const,
  settings: ['bo-settings'] as const,
}

export function invalidateBackOffice(qc: QueryClient, opts: { menu?: boolean } = {}) {
  for (const key of Object.values(boKeys)) void qc.invalidateQueries({ queryKey: key })
  void qc.invalidateQueries({ queryKey: ['audit'] })
  void qc.invalidateQueries({ queryKey: ['notifications'] })
  if (opts.menu) {
    // The storefront and the POS read the same menu
    void qc.invalidateQueries({ queryKey: shopKeys.menu })
    void qc.invalidateQueries({ queryKey: opsKeys.menu() })
  }
}

export function useInvalidateBackOffice() {
  const qc = useQueryClient()
  return useCallback((opts?: { menu?: boolean }) => invalidateBackOffice(qc, opts), [qc])
}

/** Field errors are shown inline by the form; anything else becomes a toast. */
export const onBoError = (error: unknown) => {
  if (isApiError(error) && error.fieldErrors) return
  toast.error(getErrorMessage(error))
}

/** Applies server field errors (`{ field: 'validation.…' }`) to a react-hook-form instance. */
export function applyFieldErrors(
  error: unknown,
  setError: (name: never, error: { message: string }) => void,
) {
  if (!isApiError(error) || !error.fieldErrors) return false
  for (const [field, message] of Object.entries(error.fieldErrors))
    setError(field as never, { message: String(message) })
  return true
}

/** Bilingual name for toasts (outside React). */
export const localName = (e: { nameEn: string; nameAr: string }) =>
  i18n.language === 'ar' ? e.nameAr || e.nameEn : e.nameEn
