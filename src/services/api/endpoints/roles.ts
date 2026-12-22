import type { Role, RolePayload } from '@/features/roles/schemas/role.schema'
import type { Permission } from '@/lib/modules'
import { http } from '../client'

export const rolesApi = {
  list: () => http.get<Role[]>('/roles'),
  get: (id: string) => http.get<Role>(`/roles/${id}`),
  create: (payload: RolePayload) => http.post<Role>('/roles', payload),
  update: (id: string, payload: Partial<RolePayload>) => http.patch<Role>(`/roles/${id}`, payload),
  updatePermissions: (id: string, permissions: Permission[]) =>
    http.put<Role>(`/roles/${id}/permissions`, { permissions }),
  remove: (id: string) => http.delete<void>(`/roles/${id}`),
}
