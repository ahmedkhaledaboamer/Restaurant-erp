import type {
  BackOfficeSettings,
  Ingredient,
  MovementType,
  ReferenceKind,
  StockBatch,
  StockTransfer,
  Store,
} from '@/features/inventory/schemas/inventory.schema'
import type {
  CategoryAdmin,
  Deal,
  ItemAdmin,
  ModifierGroupDef,
} from '@/features/menu-management/schemas/menu-admin.schema'
import type {
  GoodsReceipt,
  PurchaseOrder,
  SupplierInvoice,
  SupplierPayment,
  SupplierReturn,
} from '@/features/purchasing/schemas/purchasing.schema'
import type { ItemRecipe, PrepItem } from '@/features/recipes/schemas/recipe.schema'
import type { StockCount } from '@/features/stock-count/schemas/count.schema'
import type { Supplier } from '@/features/suppliers/schemas/supplier.schema'
import type { WasteEntry } from '@/features/waste/schemas/waste.schema'

/**
 * A stock movement as stored. Thousands of them are kept, so they are saved as tuples
 * (about a third of the size of objects) and expanded to `StockMovement` by the API.
 */
export type MovementRec = [
  id: string,
  type: MovementType,
  ingredientId: string,
  storeId: string,
  /** Signed, stock units */
  qty: number,
  /** AED per stock unit */
  unitCost: number,
  refKind: ReferenceKind | null,
  refId: string | null,
  refLabel: string | null,
  reason: string | null,
  userId: string | null,
  /** Epoch ms */
  at: number,
]

/** Everything Phase 4 adds to the mock database. */
export interface BackOfficeDb {
  settings: BackOfficeSettings
  stores: Store[]
  ingredients: Ingredient[]
  /** Batches with stock left (a negative batch records stock issued that was never received) */
  batches: StockBatch[]
  movements: MovementRec[]
  preps: PrepItem[]
  recipes: ItemRecipe[]
  /** Shared modifier-group library; items link to it through `itemAdmin[id].modifierLinks` */
  modifierGroups: ModifierGroupDef[]
  itemAdmin: Record<string, ItemAdmin>
  categoryAdmin: Record<string, CategoryAdmin>
  deals: Deal[]
  suppliers: Supplier[]
  purchaseOrders: PurchaseOrder[]
  receipts: GoodsReceipt[]
  invoices: SupplierInvoice[]
  payments: SupplierPayment[]
  returns: SupplierReturn[]
  transfers: StockTransfer[]
  counts: StockCount[]
  waste: WasteEntry[]
  /**
   * Portions sold per day (Dubai date) for every `itemId` or `itemId:sizeId` in `keys`;
   * drives theoretical usage and the costing reports.
   */
  sales: { keys: string[]; days: Record<string, number[]> }
  /** Order-item ids whose stock has already been deducted */
  synced: Record<string, 1>
  alertsRead: string[]
  /** Running numbers for PO-, GRN-, TRF-, CNT-, PAY-, RET-, and movement ids */
  seq: Record<string, number>
}
