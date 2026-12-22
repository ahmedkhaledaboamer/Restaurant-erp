import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { auditApi } from '@/services/api'
import type { ListQuery } from '@/services/api/types'

export const auditKeys = {
  all: ['audit'] as const,
  list: (query: ListQuery) => [...auditKeys.all, 'list', query] as const,
  detail: (id: string) => [...auditKeys.all, 'detail', id] as const,
}

export function useAuditLogs(query: ListQuery) {
  return useQuery({
    queryKey: auditKeys.list(query),
    queryFn: ({ signal }) => auditApi.list(query, signal),
    placeholderData: keepPreviousData,
  })
}

export const fetchAllAuditLogs = (query: ListQuery) =>
  auditApi.list({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)
