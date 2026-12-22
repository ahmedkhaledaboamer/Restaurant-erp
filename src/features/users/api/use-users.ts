import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { authKeys } from '@/features/auth/api/use-auth'
import { getErrorMessage } from '@/lib/errors'
import i18n from '@/lib/i18n'
import { isApiError, usersApi } from '@/services/api'
import type { ListQuery, Paginated } from '@/services/api/types'
import type { BulkUserAction, User, UserPayload, UserStatus } from '../schemas/user.schema'

export const userKeys = {
  all: ['users'] as const,
  lists: () => [...userKeys.all, 'list'] as const,
  list: (query: ListQuery) => [...userKeys.lists(), query] as const,
  details: () => [...userKeys.all, 'detail'] as const,
  detail: (id: string) => [...userKeys.details(), id] as const,
}

/* ─── Queries ───────────────────────────────────────────────────────────── */

export function useUsers(query: ListQuery, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: userKeys.list(query),
    queryFn: ({ signal }) => usersApi.list(query, signal),
    placeholderData: keepPreviousData,
    ...options,
  })
}

export function useUser(id: string | undefined) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: userKeys.detail(id ?? ''),
    queryFn: () => usersApi.get(id!),
    enabled: Boolean(id),
    // Paint instantly from any list that already holds this user
    placeholderData: () =>
      qc
        .getQueriesData<Paginated<User>>({ queryKey: userKeys.lists() })
        .flatMap(([, page]) => page?.data ?? [])
        .find((u) => u.id === id),
  })
}

/** Every user matching the query (for export). */
export const fetchAllUsers = (query: ListQuery) =>
  usersApi.list({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

/* ─── Optimistic cache helpers ──────────────────────────────────────────── */

type Updater = (user: User) => User | null // null = removed

async function optimistic(qc: QueryClient, ids: string[], update: Updater) {
  await qc.cancelQueries({ queryKey: userKeys.all })
  const lists = qc.getQueriesData<Paginated<User>>({ queryKey: userKeys.lists() })
  const details = qc.getQueriesData<User>({ queryKey: userKeys.details() })

  qc.setQueriesData<Paginated<User>>({ queryKey: userKeys.lists() }, (old) => {
    if (!old) return old
    let removed = 0
    const data = old.data.flatMap((u) => {
      if (!ids.includes(u.id)) return [u]
      const next = update(u)
      if (!next) removed++
      return next ? [next] : []
    })
    return { ...old, data, meta: { ...old.meta, total: old.meta.total - removed } }
  })
  qc.setQueriesData<User>({ queryKey: userKeys.details() }, (old) =>
    old && ids.includes(old.id) ? (update(old) ?? old) : old,
  )

  return () => {
    lists.forEach(([key, data]) => qc.setQueryData(key, data))
    details.forEach(([key, data]) => qc.setQueryData(key, data))
  }
}

function invalidateRelated(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: userKeys.all })
  void qc.invalidateQueries({ queryKey: ['audit'] })
  void qc.invalidateQueries({ queryKey: ['roles'] })
  void qc.invalidateQueries({ queryKey: authKeys.me })
}

const onMutationError = (error: unknown) => {
  // Field errors (e.g. email taken) are shown inline by the form
  if (isApiError(error) && error.fieldErrors) return
  toast.error(getErrorMessage(error))
}

/* ─── Mutations ─────────────────────────────────────────────────────────── */

export function useCreateUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: usersApi.create,
    onSuccess: (user) => {
      toast.success(i18n.t('users.toast.created', { name: user.name }))
      invalidateRelated(qc)
    },
    onError: onMutationError,
  })
}

export function useUpdateUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<UserPayload> }) =>
      usersApi.update(id, payload),
    onMutate: ({ id, payload }) =>
      optimistic(qc, [id], (u) => {
        const { pin, ...rest } = payload
        return { ...u, ...rest, hasPin: pin ? true : u.hasPin }
      }),
    onSuccess: (user) => toast.success(i18n.t('users.toast.updated', { name: user.name })),
    onError: (error, _v, rollback) => {
      rollback?.()
      onMutationError(error)
    },
    onSettled: () => invalidateRelated(qc),
  })
}

export function useSetUserStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: UserStatus; name: string }) =>
      usersApi.setStatus(id, status),
    onMutate: ({ id, status }) => optimistic(qc, [id], (u) => ({ ...u, status })),
    onSuccess: (_d, { status, name }) =>
      toast.success(
        i18n.t(status === 'active' ? 'users.toast.activated' : 'users.toast.deactivated', { name }),
      ),
    onError: (error, _v, rollback) => {
      rollback?.()
      onMutationError(error)
    },
    onSettled: () => invalidateRelated(qc),
  })
}

export function useDeleteUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: string; name: string }) => usersApi.remove(id),
    onMutate: ({ id }) => optimistic(qc, [id], () => null),
    onSuccess: (_d, { name }) => toast.success(i18n.t('users.toast.deleted', { name })),
    onError: (error, _v, rollback) => {
      rollback?.()
      onMutationError(error)
    },
    onSettled: () => invalidateRelated(qc),
  })
}

export function useBulkUsers() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ action, ids }: { action: BulkUserAction; ids: string[] }) =>
      usersApi.bulk(action, ids),
    onMutate: ({ action, ids }) =>
      optimistic(qc, ids, (u) =>
        action === 'delete'
          ? null
          : { ...u, status: action === 'activate' ? 'active' : 'inactive' },
      ),
    onSuccess: ({ affected }, { action }) =>
      toast.success(i18n.t(`users.toast.bulk.${action}`, { count: affected })),
    onError: (error, _v, rollback) => {
      rollback?.()
      onMutationError(error)
    },
    onSettled: () => invalidateRelated(qc),
  })
}

export function useResetPin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: string }) => usersApi.resetPin(id),
    onError: onMutationError,
    onSettled: () => invalidateRelated(qc),
  })
}
