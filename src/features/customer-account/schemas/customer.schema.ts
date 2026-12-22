import { z } from 'zod'
import type { Promo } from '@/features/customer-menu/schemas/menu.schema'

/** Local part of a UAE mobile number after +971: 5X XXX XXXX */
export const UAE_MOBILE_LOCAL = /^5\d{8}$/

export const uaeMobileLocal = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, '').replace(/^0/, ''))
  .refine((v) => UAE_MOBILE_LOCAL.test(v), 'validation.uaeMobile')

export const LOYALTY_TIERS = ['silver', 'gold'] as const
export type LoyaltyTier = (typeof LOYALTY_TIERS)[number]
/** Lifetime points needed for Gold */
export const GOLD_THRESHOLD = 1000

export interface Customer {
  id: string
  name: string
  phone: string
  email: string
  language: 'en' | 'ar'
  createdAt: string
  points: number
  lifetimePoints: number
  tier: LoyaltyTier
}

export interface CustomerSession {
  token: string
  customer: Customer
  isNew: boolean
}

export interface OtpRequestResult {
  requestId: string
  expiresInSeconds: number
  resendInSeconds: number
  /** Mock API only — shown in a development toast instead of an SMS */
  devCode?: string
}

/* ─── Addresses ─────────────────────────────────────────────────────────── */

export const ADDRESS_LABELS = ['home', 'work', 'other'] as const
export type AddressLabel = (typeof ADDRESS_LABELS)[number]

export interface Address {
  id: string
  label: AddressLabel
  zoneId: string
  building: string
  apartment: string
  street: string
  landmark: string
  /** Pin from the map picker (placeholder until Google Maps is wired in) */
  lat: number | null
  lng: number | null
  isDefault: boolean
}

export const addressFormSchema = z.object({
  label: z.enum(ADDRESS_LABELS),
  zoneId: z.string().min(1, 'validation.zoneRequired'),
  building: z.string().trim().min(2, 'validation.minChars2').max(80, 'validation.maxChars80'),
  apartment: z.string().trim().min(1, 'validation.required').max(20, 'validation.maxChars20'),
  street: z.string().trim().max(80, 'validation.maxChars80'),
  landmark: z.string().trim().max(120, 'validation.maxChars120'),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
})
export type AddressFormValues = z.infer<typeof addressFormSchema>
export type AddressPayload = AddressFormValues & { isDefault?: boolean }

/* ─── Profile ───────────────────────────────────────────────────────────── */

export const profileFormSchema = z.object({
  name: z.string().trim().min(2, 'validation.minChars2').max(60, 'validation.maxChars60'),
  email: z.string().trim().email('validation.email').or(z.literal('')),
  language: z.enum(['en', 'ar']),
})
export type ProfileFormValues = z.infer<typeof profileFormSchema>

/* ─── Loyalty ───────────────────────────────────────────────────────────── */

export type LoyaltyTransactionType = 'earned' | 'redeemed' | 'bonus'

export interface LoyaltyTransaction {
  id: string
  type: LoyaltyTransactionType
  points: number
  orderNumber: string | null
  descriptionEn: string
  descriptionAr: string
  createdAt: string
}

export interface LoyaltySummary {
  points: number
  lifetimePoints: number
  tier: LoyaltyTier
  nextTier: LoyaltyTier | null
  pointsToNextTier: number
  /** AED value of the current balance (100 points = AED 10) */
  pointsValue: number
  history: LoyaltyTransaction[]
  coupons: Promo[]
}
