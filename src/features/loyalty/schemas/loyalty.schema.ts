import { z } from 'zod'
import type { Promo } from '@/features/customer-menu/schemas/menu.schema'
import {
  LOYALTY_TIERS,
  type LoyaltyTier,
} from '@/features/customer-account/schemas/customer.schema'

export interface LoyaltyTierSettings {
  key: LoyaltyTier
  /** Lifetime points needed */
  threshold: number
  /** Points multiplier for this tier */
  multiplier: number
  benefitsEn: string
  benefitsAr: string
}

export interface LoyaltySettings {
  enabled: boolean
  /** Points earned per AED 1 spent */
  pointsPerAed: number
  /** Points needed for AED 1 off */
  pointsPerAedRedeemed: number
  /** Points expire this many months after they are earned (0 = never) */
  expiryMonths: number
  welcomePoints: number
  tiers: LoyaltyTierSettings[]
}

export const loyaltySettingsSchema = z.object({
  enabled: z.boolean(),
  pointsPerAed: z.coerce.number().min(0).max(100),
  pointsPerAedRedeemed: z.coerce.number().int().min(1).max(1000),
  expiryMonths: z.coerce.number().int().min(0).max(60),
  welcomePoints: z.coerce.number().int().min(0).max(10_000),
  tiers: z
    .array(
      z.object({
        key: z.enum(LOYALTY_TIERS),
        threshold: z.coerce.number().int().min(0),
        multiplier: z.coerce.number().min(1).max(5),
        benefitsEn: z.string().max(200),
        benefitsAr: z.string().max(200),
      }),
    )
    .length(LOYALTY_TIERS.length),
})
export type LoyaltySettingsValues = z.input<typeof loyaltySettingsSchema>

export const PROMO_CHANNELS = ['web', 'app', 'pos'] as const
export type PromoChannel = (typeof PROMO_CHANNELS)[number]

/** Admin-only promo rules layered on Phase 2's Promo (kept backward compatible). */
export interface PromoRules {
  active: boolean
  startsAt: string | null
  /** null = unlimited */
  maxUses: number | null
  perCustomerLimit: number | null
  channels: PromoChannel[]
  createdAt: string
}

export interface PromoUsage {
  uses: number
  discountGiven: number
  revenue: number
  customers: number
  lastUsedAt: string | null
}

export type AdminPromo = Promo & PromoRules & { usage: PromoUsage; status: PromoStatus }

export type PromoStatus = 'active' | 'scheduled' | 'expired' | 'paused' | 'exhausted'

export const promoFormSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{3,16}$/, 'validation.promoCode'),
    type: z.enum(['percent', 'fixed']),
    value: z.coerce.number().positive('validation.positive'),
    minOrder: z.coerce.number().min(0),
    maxDiscount: z.coerce.number().min(0).nullable(),
    startsAt: z.string().or(z.literal('')),
    expiresAt: z.string().or(z.literal('')),
    orderTypes: z.array(z.enum(['dineIn', 'pickup', 'delivery'])),
    channels: z.array(z.enum(PROMO_CHANNELS)).min(1, 'validation.required'),
    maxUses: z.coerce.number().int().min(1).nullable(),
    perCustomerLimit: z.coerce.number().int().min(1).nullable(),
    descriptionEn: z.string().trim().min(2, 'validation.minChars2').max(140),
    descriptionAr: z.string().trim().min(2, 'validation.minChars2').max(140),
    active: z.boolean(),
  })
  .refine((v) => v.type !== 'percent' || v.value <= 100, {
    path: ['value'],
    message: 'validation.percentMax',
  })
  .refine((v) => !v.startsAt || !v.expiresAt || v.expiresAt >= v.startsAt, {
    path: ['expiresAt'],
    message: 'validation.dateOrder',
  })
export type PromoFormValues = z.input<typeof promoFormSchema>
export type PromoPayload = z.output<typeof promoFormSchema>

export interface LoyaltyProgramSummary {
  members: number
  tiers: Record<string, number>
  pointsOutstanding: number
  /** AED value of outstanding points */
  liability: number
  earnedThisMonth: number
  redeemedThisMonth: number
}

export interface PromoStats {
  promo: AdminPromo
  daily: { date: string; uses: number; discount: number; revenue: number }[]
  topCustomers: { name: string; uses: number; discount: number }[]
}
