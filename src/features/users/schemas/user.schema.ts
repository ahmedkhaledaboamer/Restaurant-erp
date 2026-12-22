import { z } from 'zod'
import type { LanguageCode } from '@/lib/i18n'

export const USER_STATUSES = ['active', 'inactive'] as const
export type UserStatus = (typeof USER_STATUSES)[number]

export interface User {
  id: string
  name: string
  email: string
  /** E.164, e.g. +971501234567 */
  phone: string
  roleId: string
  branchIds: string[]
  language: LanguageCode
  status: UserStatus
  avatarUrl: string | null
  hasPin: boolean
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
}

/** UAE numbers: mobile 5X XXX XXXX or landline (2,3,4,6,7,9) XXX XXXX — entered without +971. */
export const UAE_LOCAL_PHONE = /^(5[024568]\d{7}|[234679]\d{7})$/

export const normalizeLocalPhone = (value: string) => value.replace(/\D/g, '').replace(/^0/, '')

export const userFormSchema = (mode: 'create' | 'edit') =>
  z.object({
    name: z.string().trim().min(2, 'validation.minChars2').max(60, 'validation.maxChars60'),
    email: z.string().trim().min(1, 'validation.required').email('validation.email'),
    phoneLocal: z
      .string()
      .min(1, 'validation.required')
      .transform(normalizeLocalPhone)
      .refine((v) => UAE_LOCAL_PHONE.test(v), 'validation.uaePhone'),
    roleId: z.string().min(1, 'validation.required'),
    branchIds: z.array(z.string()).min(1, 'validation.branchRequired'),
    pin:
      mode === 'create'
        ? z.string().regex(/^\d{4,6}$/, 'validation.pin')
        : z.union([z.literal(''), z.string().regex(/^\d{4,6}$/, 'validation.pin')]),
    language: z.enum(['en', 'ar']),
    active: z.boolean(),
    avatarUrl: z.string().nullable(),
  })

export type UserFormInput = z.input<ReturnType<typeof userFormSchema>>
export type UserFormValues = z.output<ReturnType<typeof userFormSchema>>

export interface UserPayload {
  name: string
  email: string
  phone: string
  roleId: string
  branchIds: string[]
  language: LanguageCode
  status: UserStatus
  avatarUrl: string | null
  /** Only sent when creating or changing the PIN */
  pin?: string
}

export const toUserPayload = (values: UserFormValues): UserPayload => ({
  name: values.name,
  email: values.email.toLowerCase(),
  phone: `+971${values.phoneLocal}`,
  roleId: values.roleId,
  branchIds: values.branchIds,
  language: values.language,
  status: values.active ? 'active' : 'inactive',
  avatarUrl: values.avatarUrl,
  ...(values.pin ? { pin: values.pin } : {}),
})

export type BulkUserAction = 'activate' | 'deactivate' | 'delete'
