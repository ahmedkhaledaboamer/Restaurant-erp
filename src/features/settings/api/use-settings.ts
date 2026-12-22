import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/errors'
import i18n from '@/lib/i18n'
import { branchesApi, isApiError, settingsApi } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type { BranchPayload, RestaurantProfile } from '../schemas/settings.schema'

export const settingsKeys = {
  profile: ['settings', 'profile'] as const,
}

export const branchKeys = {
  all: ['branches'] as const,
  list: (query: ListQuery) => [...branchKeys.all, 'list', query] as const,
  options: () => [...branchKeys.all, 'options'] as const,
}

const onError = (error: unknown) => {
  if (isApiError(error) && error.fieldErrors) return
  toast.error(getErrorMessage(error))
}

export function useRestaurantProfile() {
  return useQuery({ queryKey: settingsKeys.profile, queryFn: settingsApi.getProfile })
}

export function useUpdateRestaurantProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: RestaurantProfile) => settingsApi.updateProfile(payload),
    onSuccess: (profile) => {
      qc.setQueryData(settingsKeys.profile, profile)
      toast.success(i18n.t('settings.toast.profileSaved'))
      void qc.invalidateQueries({ queryKey: ['audit'] })
    },
    onError,
  })
}

/** All branches (lightweight) — for selects and the branch switcher. */
export function useBranchOptions(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: branchKeys.options(),
    queryFn: branchesApi.options,
    staleTime: 5 * 60_000,
    ...options,
  })
}

export function useBranches(query: ListQuery) {
  return useQuery({
    queryKey: branchKeys.list(query),
    queryFn: ({ signal }) => branchesApi.list(query, signal),
    placeholderData: keepPreviousData,
  })
}

export const fetchAllBranches = (query: ListQuery) =>
  branchesApi.list({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export function useSaveBranch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id?: string; payload: BranchPayload }) =>
      id ? branchesApi.update(id, payload) : branchesApi.create(payload),
    onSuccess: (branch, { id }) => {
      toast.success(
        i18n.t(id ? 'settings.toast.branchUpdated' : 'settings.toast.branchCreated', {
          name: branch.nameEn,
        }),
      )
      void qc.invalidateQueries({ queryKey: branchKeys.all })
      void qc.invalidateQueries({ queryKey: ['audit'] })
    },
    onError,
  })
}
