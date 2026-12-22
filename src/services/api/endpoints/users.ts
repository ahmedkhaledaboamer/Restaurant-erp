import type {
  BulkUserAction,
  User,
  UserPayload,
  UserStatus,
} from '@/features/users/schemas/user.schema'
import { http } from '../client'
import { serializeListQuery } from '../query-string'
import type { ListQuery, Paginated } from '../types'

export const usersApi = {
  list: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<User>>('/users', { params: serializeListQuery(query), signal }),
  get: (id: string) => http.get<User>(`/users/${id}`),
  create: (payload: UserPayload) => http.post<User>('/users', payload),
  update: (id: string, payload: Partial<UserPayload>) => http.patch<User>(`/users/${id}`, payload),
  remove: (id: string) => http.delete<void>(`/users/${id}`),
  setStatus: (id: string, status: UserStatus) => http.post<User>(`/users/${id}/status`, { status }),
  bulk: (action: BulkUserAction, ids: string[]) =>
    http.post<{ affected: number }>('/users/bulk', { action, ids }),
  resetPin: (id: string) => http.post<{ pin: string }>(`/users/${id}/reset-pin`),
}
