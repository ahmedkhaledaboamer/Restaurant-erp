/**
 * Inventory model. All stock is stored in the ingredient's STOCK unit (g, ml or piece);
 * kg and l are display/entry units that convert to it. Costs are AED per stock unit.
 */
import { z } from 'zod'

/* ─── Units ─────────────────────────────────────────────────────────────── */

/** Units a quantity can be entered in (recipes, counts, adjustments). */
export const MEASURE_UNITS = ['g', 'kg', 'ml', 'l', 'piece'] as const
export const measureUnitSchema = z.enum(MEASURE_UNITS)
export type MeasureUnit = z.infer<typeof measureUnitSchema>

/** Units stock is stored in (the base unit of an ingredient). */
export const STOCK_UNITS = ['g', 'ml', 'piece'] as const
export const stockUnitSchema = z.enum(STOCK_UNITS)
export type StockUnit = z.infer<typeof stockUnitSchema>

/** Packs suppliers sell in; each ingredient sets how many stock units one pack holds. */
export const PURCHASE_UNITS = [
  'kg',
  'l',
  'piece',
  'pack',
  'box',
  'carton',
  'case',
  'sack',
  'tray',
  'bottle',
  'can',
  'jar',
  'tin',
  'bag',
  'bunch',
  'dozen',
] as const
export const purchaseUnitSchema = z.enum(PURCHASE_UNITS)
export type PurchaseUnit = z.infer<typeof purchaseUnitSchema>

/* ─── Ingredients ───────────────────────────────────────────────────────── */

export const INGREDIENT_CATEGORIES = [
  'meat',
  'poultry',
  'seafood',
  'dairy',
  'produce',
  'fruit',
  'herbs',
  'bakery',
  'dryGoods',
  'oilsSauces',
  'spices',
  'beverages',
  'frozen',
  'packaging',
] as const
export const ingredientCategorySchema = z.enum(INGREDIENT_CATEGORIES)
export type IngredientCategory = z.infer<typeof ingredientCategorySchema>

export const STORAGE_TYPES = ['dry', 'chilled', 'frozen'] as const
export const storageTypeSchema = z.enum(STORAGE_TYPES)
export type StorageType = z.infer<typeof storageTypeSchema>

export const ingredientSchema = z.object({
  id: z.string(),
  sku: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  category: ingredientCategorySchema,
  baseUnit: stockUnitSchema,
  purchaseUnit: purchaseUnitSchema,
  /** Stock units in one purchase unit (1 sack = 25 000 g → 25000) */
  purchaseFactor: z.number().positive(),
  /** Reorder point, in stock units (all stores of the branch together) */
  minStock: z.number().min(0),
  /** Suggested order size, in purchase units */
  reorderQty: z.number().min(0),
  defaultSupplierId: z.string().nullable(),
  /** Weighted average cost, AED per stock unit */
  avgCost: z.number().min(0),
  /** Last price paid, AED per purchase unit */
  lastPrice: z.number().min(0),
  shelfLifeDays: z.number().int().min(0),
  storage: storageTypeSchema,
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type Ingredient = z.infer<typeof ingredientSchema>

export const ingredientFormSchema = z.object({
  nameEn: z.string().trim().min(2, 'validation.minChars2').max(80),
  nameAr: z.string().trim().min(2, 'validation.minChars2').max(80),
  sku: z.string().trim().min(2, 'validation.minChars2').max(20, 'validation.maxChars20'),
  category: ingredientCategorySchema,
  baseUnit: stockUnitSchema,
  purchaseUnit: purchaseUnitSchema,
  purchaseFactor: z.coerce.number().positive('validation.positive'),
  minStock: z.coerce.number().min(0, 'validation.nonNegative'),
  reorderQty: z.coerce.number().min(0, 'validation.nonNegative'),
  defaultSupplierId: z.string().nullable(),
  lastPrice: z.coerce.number().min(0, 'validation.nonNegative'),
  shelfLifeDays: z.coerce.number().int().min(0, 'validation.nonNegative'),
  storage: storageTypeSchema,
  isActive: z.boolean(),
})
export type IngredientFormValues = z.infer<typeof ingredientFormSchema>

/* ─── Stores (locations) ────────────────────────────────────────────────── */

export const STORE_KINDS = ['main', 'kitchen', 'bar', 'freezer'] as const
export const storeKindSchema = z.enum(STORE_KINDS)
export type StoreKind = z.infer<typeof storeKindSchema>

export const storeSchema = z.object({
  id: z.string(),
  branchId: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  kind: storeKindSchema,
  isActive: z.boolean(),
})
export type Store = z.infer<typeof storeSchema>

/* ─── Batches & movements ───────────────────────────────────────────────── */

export const batchSchema = z.object({
  id: z.string(),
  ingredientId: z.string(),
  storeId: z.string(),
  /** Remaining quantity, stock units */
  qty: z.number(),
  /** Received quantity, stock units */
  receivedQty: z.number(),
  /** AED per stock unit */
  unitCost: z.number(),
  receivedAt: z.string(),
  /** yyyy-MM-dd (Dubai), null for items without an expiry */
  expiryDate: z.string().nullable(),
  /** e.g. GRN number */
  source: z.string().nullable(),
})
export type StockBatch = z.infer<typeof batchSchema>

export const MOVEMENT_TYPES = [
  'purchase',
  'sale',
  'transfer_in',
  'transfer_out',
  'waste',
  'adjustment',
  'count_variance',
  'return_to_supplier',
] as const
export const movementTypeSchema = z.enum(MOVEMENT_TYPES)
export type MovementType = z.infer<typeof movementTypeSchema>

export const REFERENCE_KINDS = [
  'grn',
  'order',
  'sales',
  'transfer',
  'waste',
  'adjustment',
  'count',
  'return',
  'opening',
] as const
export type ReferenceKind = (typeof REFERENCE_KINDS)[number]

export const movementSchema = z.object({
  id: z.string(),
  type: movementTypeSchema,
  ingredientId: z.string(),
  storeId: z.string(),
  /** Signed, stock units (+ in, − out) */
  qty: z.number(),
  /** AED per stock unit */
  unitCost: z.number(),
  /** Signed AED */
  value: z.number(),
  reference: z
    .object({ kind: z.enum(REFERENCE_KINDS), id: z.string(), label: z.string() })
    .nullable(),
  reason: z.string().nullable(),
  userId: z.string().nullable(),
  userName: z.string(),
  createdAt: z.string(),
})
export type StockMovement = z.infer<typeof movementSchema>

/* ─── Stock views ───────────────────────────────────────────────────────── */

export const STOCK_STATUSES = ['ok', 'low', 'out', 'expiring'] as const
export type StockStatus = (typeof STOCK_STATUSES)[number]

export interface StockRow extends Ingredient {
  onHand: number
  /** storeId → stock units */
  byStore: Record<string, number>
  value: number
  status: StockStatus
  /** Nearest expiry among batches with stock (yyyy-MM-dd) */
  nearestExpiry: string | null
  /** Stock that will expire before it is used at the current rate (stock units) */
  expiringQty: number
  /** Average sales + waste per day over the last four weeks (stock units) */
  dailyUsage: number
  supplierNameEn: string | null
  supplierNameAr: string | null
}

export interface StockSummary {
  totalValue: number
  lowCount: number
  outCount: number
  expiringCount: number
  ingredientsCount: number
}

export interface PricePoint {
  date: string
  /** AED per purchase unit */
  price: number
  supplierId: string
  reference: string
}

export interface RecipeUsage {
  kind: 'item' | 'prep' | 'modifier'
  id: string
  nameEn: string
  nameAr: string
  /** Stock units per portion / batch / option */
  qty: number
}

export interface IngredientDetail {
  ingredient: StockRow
  batches: StockBatch[]
  priceHistory: PricePoint[]
  usedIn: RecipeUsage[]
}

/* ─── Transfers & adjustments ───────────────────────────────────────────── */

export const TRANSFER_STATUSES = ['draft', 'sent', 'received', 'cancelled'] as const
export type TransferStatus = (typeof TRANSFER_STATUSES)[number]

export const transferSchema = z.object({
  id: z.string(),
  number: z.string(),
  fromStoreId: z.string(),
  toStoreId: z.string(),
  status: z.enum(TRANSFER_STATUSES),
  lines: z.array(
    z.object({
      ingredientId: z.string(),
      /** Stock units */
      qty: z.number().positive(),
      receivedQty: z.number().nullable(),
    }),
  ),
  note: z.string(),
  createdAt: z.string(),
  createdBy: z.string(),
  sentAt: z.string().nullable(),
  receivedAt: z.string().nullable(),
  receivedBy: z.string().nullable(),
})
export type StockTransfer = z.infer<typeof transferSchema>

export const transferFormSchema = z
  .object({
    fromStoreId: z.string().min(1, 'validation.required'),
    toStoreId: z.string().min(1, 'validation.required'),
    note: z.string().max(200),
    lines: z
      .array(
        z.object({
          ingredientId: z.string().min(1, 'validation.required'),
          qty: z.coerce.number().positive('validation.positive'),
          unit: measureUnitSchema,
        }),
      )
      .min(1, 'validation.linesRequired'),
  })
  .refine((v) => v.fromStoreId !== v.toStoreId, {
    path: ['toStoreId'],
    message: 'validation.sameStore',
  })
export type TransferFormValues = z.infer<typeof transferFormSchema>

export const ADJUSTMENT_REASONS = [
  'damage',
  'found',
  'correction',
  'sampling',
  'theft',
  'other',
] as const
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number]

export const adjustmentFormSchema = z.object({
  ingredientId: z.string().min(1, 'validation.required'),
  storeId: z.string().min(1, 'validation.required'),
  direction: z.enum(['in', 'out']),
  qty: z.coerce.number().positive('validation.positive'),
  unit: measureUnitSchema,
  reason: z.enum(ADJUSTMENT_REASONS),
  note: z.string().max(200),
})
export type AdjustmentFormValues = z.infer<typeof adjustmentFormSchema>

/* ─── Theoretical vs actual usage ───────────────────────────────────────── */

export interface UsageRow {
  ingredientId: string
  nameEn: string
  nameAr: string
  baseUnit: StockUnit
  opening: number
  purchases: number
  transfersIn: number
  transfersOut: number
  returns: number
  closing: number
  waste: number
  theoretical: number
  actual: number
  variance: number
  varianceValue: number
  variancePct: number | null
}

export interface UsageReport {
  from: string
  to: string
  openingCount: { id: string; number: string; date: string } | null
  closingCount: { id: string; number: string; date: string } | null
  rows: UsageRow[]
  totals: { theoreticalValue: number; actualValue: number; varianceValue: number }
}

/* ─── Alerts ────────────────────────────────────────────────────────────── */

export const ALERT_KINDS = [
  'lowStock',
  'outOfStock',
  'expiring',
  'priceIncrease',
  'invoiceOverdue',
] as const
export type AlertKind = (typeof ALERT_KINDS)[number]

export interface StockAlert {
  /** Stable id, e.g. `lowStock:ing_tomato` */
  id: string
  kind: AlertKind
  severity: 'critical' | 'warning' | 'info'
  params: Record<string, string | number>
  /** Where the alert links to */
  link: { to: string; id: string }
  createdAt: string
  read: boolean
}

/* ─── Settings ──────────────────────────────────────────────────────────── */

export const backOfficeSettingsSchema = z.object({
  /** Food cost % above this shows a warning */
  costThresholdPct: z.coerce.number().min(1).max(100),
  /** Default target cost % for the suggested price */
  targetCostPct: z.coerce.number().min(1).max(100),
  /** Purchase orders above this total (AED, incl. VAT) need approval */
  poApprovalThreshold: z.coerce.number().min(0),
  /** Alert when a price rises by more than this % */
  priceIncreaseAlertPct: z.coerce.number().min(0).max(100),
  /** Batches expiring within this many days are flagged */
  expiryWarningDays: z.coerce.number().int().min(1).max(60),
})
export type BackOfficeSettings = z.infer<typeof backOfficeSettingsSchema>

/* ─── Lookups & rows ────────────────────────────────────────────────────── */

export interface IngredientLite {
  id: string
  sku: string
  nameEn: string
  nameAr: string
  category: IngredientCategory
  baseUnit: StockUnit
  purchaseUnit: PurchaseUnit
  purchaseFactor: number
  avgCost: number
  lastPrice: number
  defaultSupplierId: string | null
  isActive: boolean
}

export interface InventoryLookups {
  stores: Store[]
  suppliers: {
    id: string
    nameEn: string
    nameAr: string
    paymentTerms: string
    isActive: boolean
  }[]
  ingredients: IngredientLite[]
  branches: { id: string; nameEn: string; nameAr: string }[]
}

export interface TransferRow extends StockTransfer {
  createdByName: string
}

export interface BackOfficeSettingsView extends BackOfficeSettings {
  vatPercent: number
  pricesIncludeVat: boolean
}
