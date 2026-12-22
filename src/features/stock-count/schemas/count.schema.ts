import { z } from 'zod'
import { ingredientCategorySchema } from '@/features/inventory/schemas/inventory.schema'

export const COUNT_STATUSES = ['inProgress', 'submitted', 'approved', 'cancelled'] as const
export type CountStatus = (typeof COUNT_STATUSES)[number]

export const COUNT_TEMPLATES = ['daily', 'weekly', 'monthly'] as const
export type CountTemplate = (typeof COUNT_TEMPLATES)[number]

export const countLineSchema = z.object({
  ingredientId: z.string(),
  storeId: z.string(),
  /** System quantity when the count started (stock units) */
  systemQty: z.number(),
  /** Stock units; null = not counted yet */
  countedQty: z.number().nullable(),
  /** AED per stock unit at the time of the count */
  unitCost: z.number(),
})
export type CountLine = z.infer<typeof countLineSchema>

export const stockCountSchema = z.object({
  id: z.string(),
  number: z.string(),
  name: z.string(),
  type: z.enum(['full', 'partial']),
  template: z.enum(COUNT_TEMPLATES).nullable(),
  storeIds: z.array(z.string()),
  categories: z.array(ingredientCategorySchema),
  blind: z.boolean(),
  status: z.enum(COUNT_STATUSES),
  lines: z.array(countLineSchema),
  createdBy: z.string(),
  createdAt: z.string(),
  submittedAt: z.string().nullable(),
  approvedBy: z.string().nullable(),
  approvedAt: z.string().nullable(),
})
export type StockCount = z.infer<typeof stockCountSchema>

export interface StockCountRow extends Omit<StockCount, 'lines'> {
  linesCount: number
  countedCount: number
  varianceValue: number
}

export const countFormSchema = z.object({
  name: z.string().trim().min(2, 'validation.minChars2').max(60),
  type: z.enum(['full', 'partial']),
  template: z.enum(COUNT_TEMPLATES).nullable(),
  storeIds: z.array(z.string()).min(1, 'validation.required'),
  categories: z.array(ingredientCategorySchema),
  blind: z.boolean(),
})
export type CountFormValues = z.infer<typeof countFormSchema>

export interface StockCountListRow extends StockCountRow {
  createdByName: string
}

export interface StockCountDetail extends StockCount {
  /** Blind count still in progress: systemQty is withheld (sent as 0) */
  systemHidden: boolean
  createdByName: string
  approvedByName: string
}
