import { z } from 'zod'
import { measureUnitSchema } from '@/features/inventory/schemas/inventory.schema'

export const WASTE_REASONS = [
  'expired',
  'spoiled',
  'dropped',
  'wrongOrder',
  'overproduction',
  'staffMeal',
] as const
export type WasteReason = (typeof WASTE_REASONS)[number]

export const wasteEntrySchema = z.object({
  id: z.string(),
  kind: z.enum(['ingredient', 'item']),
  ingredientId: z.string().nullable(),
  itemId: z.string().nullable(),
  sizeId: z.string().nullable(),
  storeId: z.string(),
  /** Stock units for ingredients, portions for menu items */
  qty: z.number().positive(),
  unit: z.string(),
  reason: z.enum(WASTE_REASONS),
  note: z.string(),
  /** Small JPEG data URL (preview only) */
  photo: z.string().nullable(),
  cost: z.number(),
  createdBy: z.string(),
  createdAt: z.string(),
})
export type WasteEntry = z.infer<typeof wasteEntrySchema>

export interface WasteRow extends WasteEntry {
  nameEn: string
  nameAr: string
}

export const wasteFormSchema = z
  .object({
    kind: z.enum(['ingredient', 'item']),
    ingredientId: z.string().nullable(),
    itemId: z.string().nullable(),
    sizeId: z.string().nullable(),
    storeId: z.string().min(1, 'validation.required'),
    qty: z.coerce.number().positive('validation.positive'),
    unit: measureUnitSchema,
    reason: z.enum(WASTE_REASONS),
    note: z.string().max(200),
    photo: z.string().nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'ingredient' && !v.ingredientId)
      ctx.addIssue({ code: 'custom', path: ['ingredientId'], message: 'validation.required' })
    if (v.kind === 'item' && !v.itemId)
      ctx.addIssue({ code: 'custom', path: ['itemId'], message: 'validation.required' })
  })
export type WasteFormValues = z.infer<typeof wasteFormSchema>

export interface WasteReport {
  totalCost: number
  entries: number
  byReason: { reason: WasteReason; cost: number; count: number }[]
  byDay: { date: string; cost: number }[]
  byIngredient: { id: string; nameEn: string; nameAr: string; cost: number }[]
}
