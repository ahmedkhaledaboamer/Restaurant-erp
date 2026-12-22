import { z } from 'zod'
import { ingredientCategorySchema } from '@/features/inventory/schemas/inventory.schema'

export const PAYMENT_TERMS = ['cash', 'net15', 'net30', 'net60'] as const
export type PaymentTerms = (typeof PAYMENT_TERMS)[number]
export const TERM_DAYS: Record<PaymentTerms, number> = { cash: 0, net15: 15, net30: 30, net60: 60 }

export const supplierSchema = z.object({
  id: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  contactName: z.string(),
  phone: z.string(),
  email: z.string(),
  /** UAE Tax Registration Number (15 digits) */
  trn: z.string(),
  address: z.string(),
  categories: z.array(ingredientCategorySchema),
  paymentTerms: z.enum(PAYMENT_TERMS),
  rating: z.number().min(1).max(5),
  openingBalance: z.number(),
  isActive: z.boolean(),
  createdAt: z.string(),
})
export type Supplier = z.infer<typeof supplierSchema>

export interface SupplierRow extends Supplier {
  /** Invoices − payments − returns (AED) */
  balance: number
  overdue: number
  lastOrderAt: string | null
  ordersCount: number
}

export const supplierFormSchema = z.object({
  nameEn: z.string().trim().min(2, 'validation.minChars2').max(80),
  nameAr: z.string().trim().min(2, 'validation.minChars2').max(80),
  contactName: z.string().trim().min(2, 'validation.minChars2').max(60),
  phone: z
    .string()
    .trim()
    .regex(/^\+971\d{8,9}$/, 'validation.uaePhone'),
  email: z.string().trim().email('validation.email'),
  trn: z
    .string()
    .trim()
    .regex(/^\d{15}$/, 'validation.trn'),
  address: z.string().trim().max(160),
  categories: z.array(ingredientCategorySchema).min(1, 'validation.required'),
  paymentTerms: z.enum(PAYMENT_TERMS),
  rating: z.coerce.number().min(1).max(5),
  openingBalance: z.coerce.number(),
  isActive: z.boolean(),
})
export type SupplierFormValues = z.infer<typeof supplierFormSchema>

export interface SuppliedIngredient {
  ingredientId: string
  nameEn: string
  nameAr: string
  purchaseUnit: string
  lastPrice: number
  lastDate: string | null
}

export interface StatementLine {
  date: string
  kind: 'opening' | 'invoice' | 'payment' | 'return'
  reference: string
  debit: number
  credit: number
  balance: number
}

export interface SupplierStatement {
  from: string
  to: string
  opening: number
  lines: StatementLine[]
  closing: number
}
