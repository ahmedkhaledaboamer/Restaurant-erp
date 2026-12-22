/** Recipes (bills of materials) and sub-recipes (prep items). */
import { z } from 'zod'
import { measureUnitSchema, stockUnitSchema } from '@/features/inventory/schemas/inventory.schema'

export const recipeLineSchema = z.object({
  id: z.string(),
  kind: z.enum(['ingredient', 'prep']),
  /** Ingredient id or prep-item id */
  refId: z.string().min(1, 'validation.required'),
  /** Net quantity that ends up on the plate */
  qty: z.coerce.number().positive('validation.positive'),
  unit: measureUnitSchema,
  /** Share of the gross quantity lost in trimming/cooking (0–90 %) */
  wastagePct: z.coerce.number().min(0, 'validation.nonNegative').max(90, 'validation.max90'),
  note: z.string().max(120),
})
export type RecipeLine = z.infer<typeof recipeLineSchema>

/** Recipe of a menu item; `sizeId` null = the item without sizes (or the default for all sizes). */
export const itemRecipeSchema = z.object({
  id: z.string(),
  itemId: z.string(),
  sizeId: z.string().nullable(),
  lines: z.array(recipeLineSchema),
  steps: z.array(z.string()),
  photo: z.string().nullable(),
  updatedAt: z.string(),
  updatedBy: z.string().nullable(),
})
export type ItemRecipe = z.infer<typeof itemRecipeSchema>

/** A batch recipe made in advance (sauces, doughs, marinades) and used by several items. */
export const prepItemSchema = z.object({
  id: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  /** One batch yields this much, in `yieldUnit` */
  yieldQty: z.number().positive(),
  yieldUnit: stockUnitSchema,
  lines: z.array(recipeLineSchema),
  steps: z.array(z.string()),
  shelfLifeHours: z.number().int().min(0),
  isActive: z.boolean(),
  updatedAt: z.string(),
})
export type PrepItem = z.infer<typeof prepItemSchema>

export const recipeFormSchema = z.object({
  lines: z.array(recipeLineSchema),
  steps: z.array(z.object({ text: z.string().max(400) })),
})
export type RecipeFormValues = z.infer<typeof recipeFormSchema>

export const prepFormSchema = z.object({
  nameEn: z.string().trim().min(2, 'validation.minChars2').max(80),
  nameAr: z.string().trim().min(2, 'validation.minChars2').max(80),
  yieldQty: z.coerce.number().positive('validation.positive'),
  yieldUnit: stockUnitSchema,
  shelfLifeHours: z.coerce.number().int().min(0, 'validation.nonNegative'),
  isActive: z.boolean(),
  lines: z.array(recipeLineSchema).min(1, 'validation.linesRequired'),
  steps: z.array(z.object({ text: z.string().max(400) })),
})
export type PrepFormValues = z.infer<typeof prepFormSchema>

/** Cost view of one item (or size), computed on the server from recipes and average costs. */
export interface ItemCosting {
  itemId: string
  sizeId: string | null
  nameEn: string
  nameAr: string
  sizeNameEn: string | null
  sizeNameAr: string | null
  categoryId: string
  /** Dine-in price incl. VAT */
  price: number
  /** Price without VAT */
  netPrice: number
  foodCost: number
  costPct: number | null
  margin: number
  hasRecipe: boolean
}

export interface PrepCosting extends PrepItem {
  batchCost: number
  /** AED per yield unit (g / ml / piece) */
  unitCost: number
  usedBy: number
}

/** An ingredient or sub-recipe the recipe builder can add. */
export interface RecipeComponent {
  id: string
  kind: 'ingredient' | 'prep'
  nameEn: string
  nameAr: string
  /** Stock unit (ingredients) or yield unit (sub-recipes) */
  unit: 'g' | 'ml' | 'piece'
  /** AED per unit */
  unitCost: number
  category: string | null
}

export interface CostingSummary {
  avgCostPct: number
  aboveThreshold: number
  missingRecipes: number
  items: number
  byCategory: {
    categoryId: string
    nameEn: string
    nameAr: string
    avgCostPct: number
    maxCostPct: number
    items: number
  }[]
}

export interface WhatIfRow extends ItemCosting {
  foodCostAfter: number
  costPctAfter: number | null
  marginAfter: number
}

export interface WhatIfResult {
  rows: WhatIfRow[]
  threshold: number
  crossing: number
}

export interface PrepDetail {
  prep: PrepCosting
  usedBy: { kind: 'item' | 'prep'; id: string; nameEn: string; nameAr: string }[]
}
