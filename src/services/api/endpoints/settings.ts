import type {
  Branch,
  BranchPayload,
  RestaurantProfile,
} from '@/features/settings/schemas/settings.schema'
import { http } from '../client'
import { serializeListQuery } from '../query-string'
import type { ListQuery, Paginated } from '../types'

export const settingsApi = {
  getProfile: () => http.get<RestaurantProfile>('/settings/profile'),
  updateProfile: (payload: RestaurantProfile) =>
    http.put<RestaurantProfile>('/settings/profile', payload),
}

export const branchesApi = {
  list: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<Branch>>('/branches', { params: serializeListQuery(query), signal }),
  /** Lightweight full list for selects/switchers */
  options: () => http.get<Branch[]>('/branches/options'),
  create: (payload: BranchPayload) => http.post<Branch>('/branches', payload),
  update: (id: string, payload: Partial<BranchPayload>) =>
    http.patch<Branch>(`/branches/${id}`, payload),
}
