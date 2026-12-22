import { z } from 'zod'

/* ─── Branches ──────────────────────────────────────────────────────────── */

export const BRANCH_STATUSES = ['active', 'inactive'] as const
export type BranchStatus = (typeof BRANCH_STATUSES)[number]

export interface Branch {
  id: string
  code: string
  nameEn: string
  nameAr: string
  address: string
  phone: string
  email: string
  managerName: string
  tablesCount: number
  isMain: boolean
  status: BranchStatus
  createdAt: string
  updatedAt: string
}

const uaePhone = /^\+971\d{8,9}$/

export const branchFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'validation.minChars2')
    .max(12, 'validation.maxChars12')
    .regex(/^[A-Z0-9-]+$/, 'validation.code'),
  nameEn: z.string().trim().min(2, 'validation.minChars2').max(60, 'validation.maxChars60'),
  nameAr: z.string().trim().min(2, 'validation.minChars2').max(60, 'validation.maxChars60'),
  address: z.string().trim().min(5, 'validation.minChars5').max(160, 'validation.maxChars160'),
  phone: z.string().trim().regex(uaePhone, 'validation.uaePhoneFull'),
  email: z.string().trim().email('validation.email').or(z.literal('')),
  managerName: z.string().trim().max(60, 'validation.maxChars60'),
  tablesCount: z.coerce.number().int('validation.integer').min(0, 'validation.min0').max(500),
  isMain: z.boolean(),
  active: z.boolean(),
})
export type BranchFormInput = z.input<typeof branchFormSchema>
export type BranchFormValues = z.output<typeof branchFormSchema>

export type BranchPayload = Omit<BranchFormValues, 'active'> & { status: BranchStatus }

/* ─── Restaurant profile ────────────────────────────────────────────────── */

export const WEEK_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type WeekDay = (typeof WEEK_DAYS)[number]

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'validation.time')

export const openingHoursSchema = z.object({
  day: z.enum(WEEK_DAYS),
  isOpen: z.boolean(),
  open: time,
  close: time,
})
export type OpeningHours = z.infer<typeof openingHoursSchema>

export const restaurantProfileSchema = z.object({
  nameEn: z.string().trim().min(2, 'validation.minChars2').max(80, 'validation.maxChars80'),
  nameAr: z.string().trim().min(2, 'validation.minChars2').max(80, 'validation.maxChars80'),
  logoUrl: z.string().nullable(),
  email: z.string().trim().email('validation.email'),
  phone: z.string().trim().regex(uaePhone, 'validation.uaePhoneFull'),
  address: z.string().trim().min(5, 'validation.minChars5').max(200, 'validation.maxChars200'),
  trn: z
    .string()
    .trim()
    .regex(/^\d{15}$/, 'validation.trn'),
  currency: z.literal('AED'),
  vatPercent: z.coerce.number().min(0, 'validation.min0').max(100, 'validation.max100'),
  serviceChargePercent: z.coerce.number().min(0, 'validation.min0').max(100, 'validation.max100'),
  pricesIncludeVat: z.boolean(),
  openingHours: z.array(openingHoursSchema).length(7),
})
export type RestaurantProfileInput = z.input<typeof restaurantProfileSchema>
export type RestaurantProfile = z.output<typeof restaurantProfileSchema>
