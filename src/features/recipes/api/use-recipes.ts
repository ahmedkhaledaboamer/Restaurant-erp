import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  boKeys,
  localName,
  onBoError,
  useInvalidateBackOffice,
} from '@/features/inventory/api/bo-cache'
import i18n from '@/lib/i18n'
import { boSettingsApi, recipesApi } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type { BackOfficeSettings } from '@/features/inventory/schemas/inventory.schema'
import type { PrepFormValues } from '../schemas/recipe.schema'

export const recipeKeys = {
  components: () => [...boKeys.recipes, 'components'] as const,
  costing: (query: ListQuery) => [...boKeys.recipes, 'costing', query] as const,
  summary: () => [...boKeys.recipes, 'summary'] as const,
  preps: (query: ListQuery) => [...boKeys.recipes, 'preps', query] as const,
  prep: (id: string) => [...boKeys.recipes, 'prep', id] as const,
}

export function useRecipeComponents() {
  return useQuery({
    queryKey: recipeKeys.components(),
    queryFn: recipesApi.components,
    staleTime: 60_000,
  })
}

export function useCosting(query: ListQuery) {
  return useQuery({
    queryKey: recipeKeys.costing(query),
    queryFn: ({ signal }) => recipesApi.costing(query, signal),
    placeholderData: keepPreviousData,
  })
}

export const fetchAllCosting = (query: ListQuery) =>
  recipesApi.costing({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export function useCostingSummary() {
  return useQuery({ queryKey: recipeKeys.summary(), queryFn: recipesApi.summary })
}

export function usePreps(query: ListQuery) {
  return useQuery({
    queryKey: recipeKeys.preps(query),
    queryFn: ({ signal }) => recipesApi.preps(query, signal),
    placeholderData: keepPreviousData,
  })
}

export function usePrep(id: string | undefined) {
  return useQuery({
    queryKey: recipeKeys.prep(id ?? ''),
    queryFn: () => recipesApi.prep(id!),
    enabled: Boolean(id),
  })
}

export function useWhatIf() {
  return useMutation({ mutationFn: recipesApi.whatIf, onError: onBoError })
}

export function useSavePrep() {
  const invalidate = useInvalidateBackOffice()
  return useMutation({
    mutationFn: ({ id, values }: { id: string | null; values: PrepFormValues }) =>
      id ? recipesApi.updatePrep(id, values) : recipesApi.createPrep(values),
    onSuccess: (prep) => {
      toast.success(i18n.t('bo.recipes.toast.prepSaved', { name: localName(prep) }))
      invalidate()
    },
    onError: onBoError,
  })
}

export function useDeletePrep() {
  const invalidate = useInvalidateBackOffice()
  return useMutation({
    mutationFn: recipesApi.deletePrep,
    onSuccess: () => {
      toast.success(i18n.t('bo.recipes.toast.prepDeleted'))
      invalidate()
    },
    onError: onBoError,
  })
}

/* ─── Back-office settings (thresholds) ─── */

export function useBoSettings() {
  return useQuery({ queryKey: boKeys.settings, queryFn: boSettingsApi.get, staleTime: 60_000 })
}

export function useUpdateBoSettings() {
  const invalidate = useInvalidateBackOffice()
  return useMutation({
    mutationFn: (values: BackOfficeSettings) => boSettingsApi.update(values),
    onSuccess: () => {
      toast.success(i18n.t('bo.settings.saved'))
      invalidate()
    },
    onError: onBoError,
  })
}
