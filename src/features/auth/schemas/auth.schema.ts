import { z } from 'zod'
import type { LanguageCode } from '@/lib/i18n'
import type { Permission } from '@/lib/modules'
import type { RoleColor } from '@/features/roles/schemas/role.schema'

/* ─── Forms ─────────────────────────────────────────────────────────────── */

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'validation.required').email('validation.email'),
  password: z.string().min(1, 'validation.required').min(6, 'validation.passwordMin'),
  remember: z.boolean(),
})
export type LoginFormValues = z.infer<typeof loginSchema>

/** ?redirect= on /login, /pin and /lock */
export const authSearchSchema = z.object({
  redirect: z.string().optional().catch(undefined),
})

/* ─── API contracts ─────────────────────────────────────────────────────── */

export interface SessionUser {
  id: string
  name: string
  email: string
  avatarUrl: string | null
  roleId: string
  roleKey: string | null
  roleNameEn: string
  roleNameAr: string
  roleColor: RoleColor
  branchIds: string[]
  language: LanguageCode
}

export interface AuthSession {
  token: string
  user: SessionUser
  permissions: Permission[]
}

export interface MeResponse {
  user: SessionUser
  permissions: Permission[]
}

export interface LoginRequest {
  email: string
  password: string
}

export interface PinLoginRequest {
  userId: string
  pin: string
}

/** Public staff card shown on the PIN login screen. */
export interface StaffMember {
  id: string
  name: string
  avatarUrl: string | null
  roleNameEn: string
  roleNameAr: string
  roleColor: RoleColor
  pinLength: number
}

export type LoginMethod = 'password' | 'pin'
