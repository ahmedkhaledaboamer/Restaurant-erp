import type { AuditLog } from '@/features/audit-log/schemas/audit.schema'
import { http } from '../client'
import { serializeListQuery } from '../query-string'
import type { ListQuery, Paginated } from '../types'

export const auditApi = {
  list: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<AuditLog>>('/audit-logs', { params: serializeListQuery(query), signal }),
  get: (id: string) => http.get<AuditLog>(`/audit-logs/${id}`),
}
