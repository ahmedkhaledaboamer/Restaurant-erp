import { useQuery } from '@tanstack/react-query'
import { usePeopleMutation } from '@/features/employees/api/mutation'
import i18n from '@/lib/i18n'
import { loyaltyApi } from '@/services/api'
import type { LoyaltySettings, PromoPayload } from '../schemas/loyalty.schema'

export const loyaltyKeys = {
  all: ['loyalty'] as const,
  settings: () => [...loyaltyKeys.all, 'settings'] as const,
  summary: () => [...loyaltyKeys.all, 'summary'] as const,
  promos: () => [...loyaltyKeys.all, 'promos'] as const,
  promoStats: (code: string) => [...loyaltyKeys.all, 'promo', code] as const,
}

export const useLoyaltySettings = () =>
  useQuery({ queryKey: loyaltyKeys.settings(), queryFn: loyaltyApi.settings })

export const useLoyaltySummary = () =>
  useQuery({ queryKey: loyaltyKeys.summary(), queryFn: loyaltyApi.summary })

export const usePromos = () =>
  useQuery({ queryKey: loyaltyKeys.promos(), queryFn: loyaltyApi.promos })

export const usePromoStats = (code: string | null) =>
  useQuery({
    queryKey: loyaltyKeys.promoStats(code ?? ''),
    queryFn: () => loyaltyApi.promoStats(code!),
    enabled: Boolean(code),
  })

export const useSaveLoyaltySettings = () =>
  usePeopleMutation({
    mutationFn: (settings: LoyaltySettings) => loyaltyApi.saveSettings(settings),
    invalidate: [loyaltyKeys.all, ['crm']],
    success: 'crm.loyalty.toast.saved',
  })

export const useSavePromo = () =>
  usePeopleMutation({
    mutationFn: ({ code, payload }: { code: string | null; payload: PromoPayload }) =>
      code ? loyaltyApi.updatePromo(code, payload) : loyaltyApi.createPromo(payload),
    invalidate: [loyaltyKeys.all],
    success: (p) => i18n.t('crm.promos.toast.saved', { code: p.code }),
  })

export const useTogglePromo = () =>
  usePeopleMutation({
    mutationFn: ({ code, active }: { code: string; active: boolean }) =>
      loyaltyApi.togglePromo(code, active),
    invalidate: [loyaltyKeys.all],
    success: (p) =>
      i18n.t(p.active ? 'crm.promos.toast.resumed' : 'crm.promos.toast.paused', { code: p.code }),
  })

export const useDeletePromo = () =>
  usePeopleMutation({
    mutationFn: (code: string) => loyaltyApi.deletePromo(code),
    invalidate: [loyaltyKeys.all],
    success: 'crm.promos.toast.deleted',
    fieldErrorsInline: false,
  })
