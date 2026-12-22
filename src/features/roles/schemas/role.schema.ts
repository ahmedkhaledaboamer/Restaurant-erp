import { z } from 'zod'
import type { Permission } from '@/lib/modules'

export const ROLE_COLORS = [
  'orange',
  'violet',
  'emerald',
  'blue',
  'rose',
  'amber',
  'cyan',
  'slate',
  'lime',
  'fuchsia',
] as const
export type RoleColor = (typeof ROLE_COLORS)[number]

/** System role keys (seeded, cannot be deleted). */
export const SYSTEM_ROLE_KEYS = [
  'owner',
  'manager',
  'cashier',
  'waiter',
  'kitchen',
  'storekeeper',
  'accountant',
  'driver',
] as const
export type SystemRoleKey = (typeof SYSTEM_ROLE_KEYS)[number]

export interface Role {
  id: string
  /** Set for seeded system roles, `null` for custom roles */
  key: SystemRoleKey | null
  nameEn: string
  nameAr: string
  description: string
  color: RoleColor
  isSystem: boolean
  permissions: Permission[]
  usersCount: number
  createdAt: string
  updatedAt: string
}

export const roleFormSchema = z.object({
  nameEn: z.string().trim().min(2, 'validation.minChars2').max(40, 'validation.maxChars40'),
  nameAr: z.string().trim().min(2, 'validation.minChars2').max(40, 'validation.maxChars40'),
  description: z.string().trim().max(160, 'validation.maxChars160'),
  color: z.enum(ROLE_COLORS),
  copyFromRoleId: z.string().optional(),
})
export type RoleFormValues = z.infer<typeof roleFormSchema>

export interface RolePayload {
  nameEn: string
  nameAr: string
  description: string
  color: RoleColor
  permissions?: Permission[]
}
