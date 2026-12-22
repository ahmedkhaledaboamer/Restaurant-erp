import { z } from 'zod'
import type { LoyaltyTier } from '@/features/customer-account/schemas/customer.schema'

export const CUSTOMER_TAGS = ['vip', 'regular', 'atRisk', 'new'] as const
export type CustomerTag = (typeof CUSTOMER_TAGS)[number]

export interface CrmCustomer {
  id: string
  name: string
  phone: string
  email: string | null
  language: 'en' | 'ar'
  createdAt: string
  /** MM-DD */
  birthday: string | null
  visits: number
  totalSpent: number
  averageTicket: number
  lastVisitAt: string | null
  tier: LoyaltyTier
  points: number
  tags: CustomerTag[]
  /** Manual tags only (computed tags are added on read) */
  manualTags: CustomerTag[]
  notes: string
  /** Has signed in to the storefront (Phase 2 account) */
  hasAccount: boolean
  marketingOptIn: boolean
}

export interface CustomerOrderSummary {
  id: string
  number: string
  createdAt: string
  type: string
  source: string
  total: number
  status: string
  items: number
  promoCode: string | null
  rating: number | null
}

export interface CustomerPointsEntry {
  id: string
  type: string
  points: number
  descriptionEn: string
  descriptionAr: string
  createdAt: string
}

export interface CustomerProfile {
  customer: CrmCustomer
  addresses: { id: string; label: string; line: string; isDefault: boolean }[]
  orders: CustomerOrderSummary[]
  favourites: { itemId: string; nameEn: string; nameAr: string; count: number }[]
  points: CustomerPointsEntry[]
  reviews: { id: string; rating: number; comment: string; createdAt: string }[]
  coupons: { code: string; uses: number; lastUsedAt: string }[]
  reservations: {
    id: string
    code: string
    date: string
    time: string
    partySize: number
    status: string
  }[]
}

export const customerFormSchema = z.object({
  name: z.string().trim().min(2, 'validation.minChars2').max(80),
  phone: z
    .string()
    .transform((v) =>
      v
        .replace(/[\s-]/g, '')
        .replace(/^0/, '')
        .replace(/^\+?971/, ''),
    )
    .refine((v) => /^5\d{8}$/.test(v), 'validation.uaeMobile'),
  email: z.string().trim().email('validation.email').or(z.literal('')),
  language: z.enum(['en', 'ar']),
  birthday: z
    .string()
    .refine(
      (v) => v === '' || /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v),
      'validation.birthday',
    ),
  notes: z.string().max(500),
  manualTags: z.array(z.enum(CUSTOMER_TAGS)),
  marketingOptIn: z.boolean(),
})
export type CustomerFormValues = z.input<typeof customerFormSchema>
export type CustomerPayload = z.output<typeof customerFormSchema>

/** A saved customer filter (used by marketing campaigns). */
export interface Segment {
  id: string
  nameEn: string
  nameAr: string
  /** URL-style filter params understood by GET /crm/customers */
  filters: Record<string, string>
  isSystem: boolean
  createdAt: string
}

export interface CustomerStats {
  total: number
  newThisMonth: number
  returning: number
  vip: number
  atRisk: number
  pointsLiability: number
  averageSpend: number
}

export interface SegmentWithCount extends Segment {
  count: number
}
