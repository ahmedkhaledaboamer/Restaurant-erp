/**
 * Back-office menu model. The customer menu (Phase 2) and the POS/KDS (Phase 3) read
 * `MenuItem` / `MenuCategory`; menu management keeps the extra admin fields next to them
 * and re-publishes the customer-facing fields whenever something is saved.
 */
import { z } from 'zod'
import {
  ALLERGENS,
  DIETARY_TAGS,
  type MenuCategory,
  type MenuImage,
  type MenuItem,
} from '@/features/customer-menu/schemas/menu.schema'
import { STATIONS } from '@/features/orders/schemas/order.schema'
import { recipeLineSchema, type ItemRecipe } from '@/features/recipes/schemas/recipe.schema'

export const CHANNELS = ['dineIn', 'takeaway', 'delivery', 'aggregator'] as const
export type Channel = (typeof CHANNELS)[number]

export const channelPricesSchema = z.object({
  dineIn: z.coerce.number().min(0, 'validation.nonNegative'),
  takeaway: z.coerce.number().min(0, 'validation.nonNegative'),
  delivery: z.coerce.number().min(0, 'validation.nonNegative'),
  aggregator: z.coerce.number().min(0, 'validation.nonNegative'),
})
export type ChannelPrices = z.infer<typeof channelPricesSchema>

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'validation.time')
export const timeWindowSchema = z.object({ from: timeSchema, to: timeSchema })

/* ─── Categories ────────────────────────────────────────────────────────── */

export interface CategoryAdmin {
  categoryId: string
  isVisible: boolean
  /** Empty = every branch */
  branchIds: string[]
  image: MenuImage | null
}

export interface AdminCategory extends MenuCategory, Omit<CategoryAdmin, 'categoryId'> {
  position: number
  itemsCount: number
}

export const categoryFormSchema = z.object({
  nameEn: z.string().trim().min(2, 'validation.minChars2').max(40),
  nameAr: z.string().trim().min(2, 'validation.minChars2').max(40),
  isVisible: z.boolean(),
  branchIds: z.array(z.string()),
  timed: z.boolean(),
  availability: timeWindowSchema,
  image: z.string().nullable(),
})
export type CategoryFormValues = z.infer<typeof categoryFormSchema>

/* ─── Modifier groups (shared library) ──────────────────────────────────── */

export const modifierOptionDefSchema = z.object({
  id: z.string(),
  nameEn: z.string().trim().min(1, 'validation.required').max(60),
  nameAr: z.string().trim().min(1, 'validation.required').max(60),
  price: z.coerce.number().min(0, 'validation.nonNegative'),
  calories: z.coerce.number().int(),
  isAvailable: z.boolean(),
  /** Stock consumed when the option is chosen (extra cheese = +20 g cheddar) */
  ingredients: z.array(recipeLineSchema),
})
export type ModifierOptionDef = z.infer<typeof modifierOptionDefSchema>

export const modifierGroupDefSchema = z.object({
  id: z.string(),
  /** Short id used inside items and carts (unique within an item) */
  key: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  /** Defaults when attached to an item */
  min: z.number().int().min(0),
  max: z.number().int().min(1),
  options: z.array(modifierOptionDefSchema),
})
export type ModifierGroupDef = z.infer<typeof modifierGroupDefSchema>

export interface ModifierGroupRow extends ModifierGroupDef {
  usedBy: { id: string; nameEn: string; nameAr: string }[]
}

export const modifierGroupFormSchema = z
  .object({
    key: z
      .string()
      .trim()
      .regex(/^[a-z0-9-]{2,24}$/, 'validation.slug'),
    nameEn: z.string().trim().min(2, 'validation.minChars2').max(60),
    nameAr: z.string().trim().min(2, 'validation.minChars2').max(60),
    min: z.coerce.number().int().min(0, 'validation.nonNegative'),
    max: z.coerce.number().int().min(1, 'validation.positive'),
    options: z.array(modifierOptionDefSchema).min(1, 'validation.optionsRequired'),
  })
  .refine((v) => v.max >= v.min, { path: ['max'], message: 'validation.maxBelowMin' })
  .refine((v) => v.min <= v.options.length, {
    path: ['min'],
    message: 'validation.minAboveOptions',
  })
export type ModifierGroupFormValues = z.infer<typeof modifierGroupFormSchema>

/* ─── Items ─────────────────────────────────────────────────────────────── */

export const modifierLinkSchema = z.object({
  groupId: z.string(),
  min: z.coerce.number().int().min(0),
  max: z.coerce.number().int().min(1),
})
export type ModifierLink = z.infer<typeof modifierLinkSchema>

export interface ItemAdmin {
  itemId: string
  channelPrices: ChannelPrices
  /** sizeId → prices */
  sizePrices: Record<string, ChannelPrices>
  barcode: string
  /** Empty = every branch */
  branchIds: string[]
  /** 0 = Sunday … 6 = Saturday; all 7 = every day */
  days: number[]
  /** ISO date-time; the item comes back on sale automatically after it */
  soldOutUntil: string | null
  modifierLinks: ModifierLink[]
  isVisible: boolean
}

/** One row of the items table (customer-facing item + admin fields + costing). */
export interface AdminMenuItem extends MenuItem {
  admin: ItemAdmin
  foodCost: number
  costPct: number | null
  margin: number
  hasRecipe: boolean
}

export interface ItemDetail {
  item: AdminMenuItem
  recipes: ItemRecipe[]
}

export const sizeFormSchema = z.object({
  id: z.string(),
  nameEn: z.string().trim().min(1, 'validation.required').max(40),
  nameAr: z.string().trim().min(1, 'validation.required').max(40),
  calories: z.coerce.number().int().min(0, 'validation.nonNegative'),
  prices: channelPricesSchema,
})
export type SizeFormValues = z.infer<typeof sizeFormSchema>

export const itemFormSchema = z
  .object({
    nameEn: z.string().trim().min(2, 'validation.minChars2').max(60),
    nameAr: z.string().trim().min(2, 'validation.minChars2').max(60),
    descriptionEn: z.string().trim().max(240),
    descriptionAr: z.string().trim().max(240),
    images: z.array(z.string()),
    categoryId: z.string().min(1, 'validation.required'),
    tags: z.array(z.enum(DIETARY_TAGS)),
    allergens: z.array(z.enum(ALLERGENS)),
    calories: z.coerce.number().int().min(0, 'validation.nonNegative'),
    prepMinutes: z.coerce.number().int().min(1, 'validation.positive').max(120),
    station: z.enum(STATIONS),
    code: z
      .string()
      .trim()
      .regex(/^\d{2,5}$/, 'validation.itemCode'),
    barcode: z.string().trim().max(20, 'validation.maxChars20'),
    prices: channelPricesSchema,
    sizes: z.array(sizeFormSchema),
    modifierLinks: z.array(modifierLinkSchema),
    isVisible: z.boolean(),
    isAvailable: z.boolean(),
    branchIds: z.array(z.string()),
    days: z.array(z.number().int().min(0).max(6)).min(1, 'validation.daysRequired'),
    timed: z.boolean(),
    availability: timeWindowSchema,
    soldOutUntil: z.string().nullable(),
  })
  .refine((v) => v.modifierLinks.every((l) => l.max >= l.min), {
    path: ['modifierLinks'],
    message: 'validation.maxBelowMin',
  })
export type ItemFormValues = z.infer<typeof itemFormSchema>

/* ─── Bulk price update ─────────────────────────────────────────────────── */

export const priceUpdateSchema = z.object({
  mode: z.enum(['percent', 'amount']),
  value: z.coerce.number().refine((v) => v !== 0, 'validation.nonZero'),
  channels: z.array(z.enum(CHANNELS)).min(1, 'validation.required'),
  rounding: z.enum(['none', 'half', 'whole']),
})
export type PriceUpdateValues = z.infer<typeof priceUpdateSchema>

export interface PriceChangePreview {
  itemId: string
  sizeId: string | null
  nameEn: string
  nameAr: string
  sizeNameEn: string | null
  sizeNameAr: string | null
  channel: Channel
  before: number
  after: number
}

export type BulkItemAction =
  | { type: 'category'; categoryId: string }
  | { type: 'availability'; isAvailable: boolean }
  | ({ type: 'price' } & PriceUpdateValues)

/* ─── Combos & offers ───────────────────────────────────────────────────── */

export const DEAL_KINDS = ['combo', 'bogo', 'happyHour'] as const
export type DealKind = (typeof DEAL_KINDS)[number]

export const dealComponentSchema = z.object({
  itemId: z.string().min(1, 'validation.required'),
  sizeId: z.string().nullable(),
  qty: z.coerce.number().int().min(1, 'validation.positive'),
})

export const dealSchema = z.object({
  id: z.string(),
  kind: z.enum(DEAL_KINDS),
  nameEn: z.string(),
  nameAr: z.string(),
  isActive: z.boolean(),
  /** yyyy-MM-dd, inclusive */
  startsOn: z.string().nullable(),
  endsOn: z.string().nullable(),
  /** combo: the items in the bundle */
  components: z.array(dealComponentSchema),
  /** combo: bundle price (AED, incl. VAT) */
  price: z.number(),
  /** bogo: buy `buyQty` of `itemIds`, get `getQty` of the cheapest free */
  buyQty: z.number().int(),
  getQty: z.number().int(),
  itemIds: z.array(z.string()),
  /** happyHour: discount % on `itemIds` / `categoryIds` during the window on `days` */
  discountPct: z.number(),
  categoryIds: z.array(z.string()),
  days: z.array(z.number().int()),
  window: z.object({ from: z.string(), to: z.string() }).nullable(),
  createdAt: z.string(),
})
export type Deal = z.infer<typeof dealSchema>

export interface DealRow extends Deal {
  /** Price of the same items bought separately (combo / bogo example) */
  regularPrice: number
  saving: number
  status: 'active' | 'scheduled' | 'expired' | 'inactive'
}

export const dealFormSchema = z
  .object({
    kind: z.enum(DEAL_KINDS),
    nameEn: z.string().trim().min(2, 'validation.minChars2').max(60),
    nameAr: z.string().trim().min(2, 'validation.minChars2').max(60),
    isActive: z.boolean(),
    startsOn: z.string().nullable(),
    endsOn: z.string().nullable(),
    components: z.array(dealComponentSchema),
    price: z.coerce.number().min(0, 'validation.nonNegative'),
    buyQty: z.coerce.number().int().min(1, 'validation.positive'),
    getQty: z.coerce.number().int().min(1, 'validation.positive'),
    itemIds: z.array(z.string()),
    discountPct: z.coerce.number().min(1, 'validation.positive').max(90, 'validation.max90'),
    categoryIds: z.array(z.string()),
    days: z.array(z.number().int().min(0).max(6)),
    timed: z.boolean(),
    window: timeWindowSchema,
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'combo' && v.components.length < 2)
      ctx.addIssue({ code: 'custom', path: ['components'], message: 'validation.comboItems' })
    if (v.kind === 'bogo' && v.itemIds.length === 0)
      ctx.addIssue({ code: 'custom', path: ['itemIds'], message: 'validation.required' })
    if (v.kind === 'happyHour') {
      if (v.itemIds.length === 0 && v.categoryIds.length === 0)
        ctx.addIssue({ code: 'custom', path: ['itemIds'], message: 'validation.required' })
      if (v.days.length === 0)
        ctx.addIssue({ code: 'custom', path: ['days'], message: 'validation.daysRequired' })
    }
    if (v.startsOn && v.endsOn && v.endsOn < v.startsOn)
      ctx.addIssue({ code: 'custom', path: ['endsOn'], message: 'validation.endBeforeStart' })
  })
export type DealFormValues = z.infer<typeof dealFormSchema>

/* ─── Change history ────────────────────────────────────────────────────── */

export interface MenuChange {
  id: string
  createdAt: string
  actorName: string
  action: string
  field: string
  before: string | number | boolean | null | string[]
  after: string | number | boolean | null | string[]
}
