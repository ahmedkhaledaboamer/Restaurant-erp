import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { notificationsApi } from '@/services/api'
import type { AppNotification } from '../schemas/notification.schema'

const key = ['notifications'] as const

export function useNotifications() {
  return useQuery({ queryKey: key, queryFn: notificationsApi.list, refetchInterval: 60_000 })
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: notificationsApi.markAllRead,
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<AppNotification[]>(key)
      qc.setQueryData<AppNotification[]>(key, (old) => old?.map((n) => ({ ...n, read: true })))
      return () => qc.setQueryData(key, previous)
    },
    onError: (_e, _v, rollback) => rollback?.(),
    onSettled: () => void qc.invalidateQueries({ queryKey: key }),
  })
}

export function useMarkNotificationRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: notificationsApi.markRead,
    onMutate: (id: string) => {
      const previous = qc.getQueryData<AppNotification[]>(key)
      qc.setQueryData<AppNotification[]>(key, (old) =>
        old?.map((n) => (n.id === id ? { ...n, read: true } : n)),
      )
      return () => qc.setQueryData(key, previous)
    },
    onError: (_e, _v, rollback) => rollback?.(),
  })
}
