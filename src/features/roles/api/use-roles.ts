import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAppSelector } from '@/app/hooks'
import { authKeys } from '@/features/auth/api/use-auth'
import { getErrorMessage } from '@/lib/errors'
import i18n from '@/lib/i18n'
import type { Permission } from '@/lib/modules'
import { isApiError, rolesApi } from '@/services/api'
import type { Role, RolePayload } from '../schemas/role.schema'

export const roleKeys = {
  all: ['roles'] as const,
  list: () => [...roleKeys.all, 'list'] as const,
  detail: (id: string) => [...roleKeys.all, 'detail', id] as const,
}

export function useRoles(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: roleKeys.list(),
    queryFn: rolesApi.list,
    staleTime: 60_000,
    ...options,
  })
}

export function useRole(id: string) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: roleKeys.detail(id),
    queryFn: () => rolesApi.get(id),
    // Seed from the list cache for an instant first paint
    initialData: () => qc.getQueryData<Role[]>(roleKeys.list())?.find((r) => r.id === id),
    initialDataUpdatedAt: () => qc.getQueryState(roleKeys.list())?.dataUpdatedAt,
  })
}

const onError = (error: unknown) => {
  if (isApiError(error) && error.fieldErrors) return
  toast.error(getErrorMessage(error))
}

export function useCreateRole() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: RolePayload) => rolesApi.create(payload),
    onSuccess: (role) => {
      toast.success(i18n.t('roles.toast.created', { name: role.nameEn }))
      void qc.invalidateQueries({ queryKey: roleKeys.all })
      void qc.invalidateQueries({ queryKey: ['audit'] })
    },
    onError,
  })
}

export function useUpdateRole() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<RolePayload> }) =>
      rolesApi.update(id, payload),
    onSuccess: (role) => {
      toast.success(i18n.t('roles.toast.updated', { name: role.nameEn }))
      qc.setQueryData(roleKeys.detail(role.id), role)
      void qc.invalidateQueries({ queryKey: roleKeys.list() })
      void qc.invalidateQueries({ queryKey: authKeys.me })
    },
    onError,
  })
}

/** Saves the permission matrix (optimistic) and refreshes the session if it is the user's own role. */
export function useUpdateRolePermissions() {
  const qc = useQueryClient()
  const myRoleId = useAppSelector((s) => s.auth.user?.roleId)
  return useMutation({
    mutationFn: ({ id, permissions }: { id: string; permissions: Permission[] }) =>
      rolesApi.updatePermissions(id, permissions),
    onMutate: async ({ id, permissions }) => {
      await qc.cancelQueries({ queryKey: roleKeys.detail(id) })
      const previous = qc.getQueryData<Role>(roleKeys.detail(id))
      if (previous) qc.setQueryData(roleKeys.detail(id), { ...previous, permissions })
      return () => previous && qc.setQueryData(roleKeys.detail(id), previous)
    },
    onSuccess: (role) => {
      toast.success(i18n.t('roles.toast.permissionsSaved', { name: role.nameEn }))
      qc.setQueryData(roleKeys.detail(role.id), role)
      if (role.id === myRoleId) void qc.invalidateQueries({ queryKey: authKeys.me })
    },
    onError: (error, _v, rollback) => {
      rollback?.()
      onError(error)
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: roleKeys.list() })
      void qc.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}

export function useDeleteRole() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: string; name: string }) => rolesApi.remove(id),
    onMutate: async ({ id }) => {
      await qc.cancelQueries({ queryKey: roleKeys.list() })
      const previous = qc.getQueryData<Role[]>(roleKeys.list())
      qc.setQueryData<Role[]>(roleKeys.list(), (old) => old?.filter((r) => r.id !== id))
      return () => qc.setQueryData(roleKeys.list(), previous)
    },
    onSuccess: (_d, { name }) => toast.success(i18n.t('roles.toast.deleted', { name })),
    onError: (error, _v, rollback) => {
      rollback?.()
      onError(error)
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: roleKeys.all }),
  })
}
