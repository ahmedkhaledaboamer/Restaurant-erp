import type { DashboardSummary } from '@/features/dashboard/schemas/dashboard.schema'
import type { AppNotification } from '@/features/notifications/schemas/notification.schema'
import { http } from '../client'
import { toSearchParams } from '../query-string'

export const dashboardApi = {
  summary: (branchId: string | null) =>
    http.get<DashboardSummary>('/dashboard/summary', { params: toSearchParams({ branchId }) }),
}

export const notificationsApi = {
  list: () => http.get<AppNotification[]>('/notifications'),
  markRead: (id: string) => http.post<void>(`/notifications/${id}/read`),
  markAllRead: () => http.post<void>('/notifications/read-all'),
}
