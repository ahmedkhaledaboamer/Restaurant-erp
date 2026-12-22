import type {
  AdjustmentFormValues,
  BackOfficeSettings,
  BackOfficeSettingsView,
  Ingredient,
  IngredientDetail,
  IngredientFormValues,
  InventoryLookups,
  StockAlert,
  StockMovement,
  StockRow,
  StockSummary,
  StockTransfer,
  TransferFormValues,
  TransferRow,
  UsageReport,
} from '@/features/inventory/schemas/inventory.schema'
import type {
  AdminCategory,
  AdminMenuItem,
  BulkItemAction,
  CategoryFormValues,
  DealFormValues,
  DealRow,
  ItemDetail,
  ItemFormValues,
  MenuChange,
  ModifierGroupFormValues,
  ModifierGroupRow,
  PriceChangePreview,
  PriceUpdateValues,
} from '@/features/menu-management/schemas/menu-admin.schema'
import type {
  GoodsReceipt,
  GoodsReceiptResult,
  GoodsReceiptRow,
  GrnFormValues,
  InvoiceFormValues,
  PaymentFormValues,
  PoActionResult,
  PoFormValues,
  PurchaseOrderDetail,
  PurchaseOrderRow,
  ReorderSuggestion,
  ReturnFormValues,
  SupplierInvoiceRow,
  SupplierPayment,
  SupplierPaymentRow,
  SupplierReturn,
  SupplierReturnRow,
} from '@/features/purchasing/schemas/purchasing.schema'
import type {
  CostingSummary,
  ItemCosting,
  ItemRecipe,
  PrepCosting,
  PrepDetail,
  PrepFormValues,
  RecipeComponent,
  RecipeLine,
  WhatIfResult,
} from '@/features/recipes/schemas/recipe.schema'
import type {
  CountFormValues,
  StockCount,
  StockCountDetail,
  StockCountListRow,
  StockCountRow,
} from '@/features/stock-count/schemas/count.schema'
import type {
  SuppliedIngredient,
  SupplierFormValues,
  SupplierRow,
  SupplierStatement,
} from '@/features/suppliers/schemas/supplier.schema'
import type { WasteFormValues, WasteReport, WasteRow } from '@/features/waste/schemas/waste.schema'
import { http } from '../client'
import { serializeListQuery, toSearchParams } from '../query-string'
import type { ListQuery, Paginated } from '../types'

const list =
  <T>(path: string) =>
  (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<T>>(path, { params: serializeListQuery(query), signal })

export interface ItemPayload extends ItemFormValues {
  images: string[]
}

export interface RecipePayload {
  sizeId: string | null
  lines: RecipeLine[]
  steps: string[]
  photo: string | null
}

export interface RecipeCostResult {
  total: number
  lines: { lineId: string; stockQty: number; unitCost: number; cost: number; missing: boolean }[]
  netPrice?: number
  costPct?: number | null
  margin?: number
}

export const menuAdminApi = {
  items: list<AdminMenuItem>('/menu-admin/items'),
  item: (id: string) => http.get<ItemDetail>(`/menu-admin/items/${id}`),
  createItem: (payload: ItemPayload) => http.post<AdminMenuItem>('/menu-admin/items', payload),
  updateItem: (id: string, payload: ItemPayload) =>
    http.patch<AdminMenuItem>(`/menu-admin/items/${id}`, payload),
  deleteItem: (id: string) => http.delete<void>(`/menu-admin/items/${id}`),
  pricePreview: (ids: string[], update: PriceUpdateValues) =>
    http.post<PriceChangePreview[]>('/menu-admin/items/price-preview', { ids, update }),
  bulk: (ids: string[], action: BulkItemAction) =>
    http.post<{ updated: number }>('/menu-admin/items/bulk', { ids, action }),
  saveRecipes: (id: string, recipes: RecipePayload[]) =>
    http.put<ItemRecipe[]>(`/menu-admin/items/${id}/recipes`, { recipes }),
  history: (id: string) => http.get<MenuChange[]>(`/menu-admin/items/${id}/history`),
  categories: () => http.get<AdminCategory[]>('/menu-admin/categories'),
  createCategory: (v: CategoryFormValues) => http.post<AdminCategory>('/menu-admin/categories', v),
  updateCategory: (id: string, v: CategoryFormValues) =>
    http.patch<AdminCategory>(`/menu-admin/categories/${id}`, v),
  deleteCategory: (id: string) => http.delete<void>(`/menu-admin/categories/${id}`),
  reorderCategories: (ids: string[]) =>
    http.post<AdminCategory[]>('/menu-admin/categories/reorder', { ids }),
  modifierGroups: () => http.get<ModifierGroupRow[]>('/menu-admin/modifier-groups'),
  createModifierGroup: (v: ModifierGroupFormValues) =>
    http.post<ModifierGroupRow>('/menu-admin/modifier-groups', v),
  updateModifierGroup: (id: string, v: ModifierGroupFormValues) =>
    http.patch<ModifierGroupRow>(`/menu-admin/modifier-groups/${id}`, v),
  deleteModifierGroup: (id: string) => http.delete<void>(`/menu-admin/modifier-groups/${id}`),
  deals: () => http.get<DealRow[]>('/menu-admin/deals'),
  createDeal: (v: DealFormValues) => http.post<DealRow>('/menu-admin/deals', v),
  updateDeal: (id: string, v: DealFormValues) => http.patch<DealRow>(`/menu-admin/deals/${id}`, v),
  deleteDeal: (id: string) => http.delete<void>(`/menu-admin/deals/${id}`),
}

export const recipesApi = {
  components: () => http.get<RecipeComponent[]>('/recipes/components'),
  costing: list<ItemCosting>('/recipes/costing'),
  summary: () => http.get<CostingSummary>('/recipes/costing/summary'),
  whatIf: (changes: { ingredientId: string; pct: number }[]) =>
    http.post<WhatIfResult>('/recipes/what-if', { changes }),
  cost: (lines: RecipeLine[], price?: number) =>
    http.post<RecipeCostResult>('/recipes/cost', { lines, price }),
  preps: list<PrepCosting>('/recipes/preps'),
  prep: (id: string) => http.get<PrepDetail>(`/recipes/preps/${id}`),
  createPrep: (v: PrepFormValues) => http.post<PrepCosting>('/recipes/preps', v),
  updatePrep: (id: string, v: PrepFormValues) => http.patch<PrepCosting>(`/recipes/preps/${id}`, v),
  deletePrep: (id: string) => http.delete<void>(`/recipes/preps/${id}`),
}

export const boSettingsApi = {
  get: () => http.get<BackOfficeSettingsView>('/back-office/settings'),
  update: (v: BackOfficeSettings) => http.patch<BackOfficeSettingsView>('/back-office/settings', v),
}

export const inventoryApi = {
  stock: (query: ListQuery, store: string | undefined, signal?: AbortSignal) => {
    const params = serializeListQuery(query)
    if (store) params.set('store', store)
    return http.get<Paginated<StockRow>>('/inventory/stock', { params, signal })
  },
  summary: (store?: string) =>
    http.get<StockSummary>('/inventory/summary', { params: toSearchParams({ store }) }),
  lookups: () => http.get<InventoryLookups>('/inventory/lookups'),
  ingredient: (id: string) => http.get<IngredientDetail>(`/inventory/ingredients/${id}`),
  movements: (id: string, query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<StockMovement>>(`/inventory/ingredients/${id}/movements`, {
      params: serializeListQuery(query),
      signal,
    }),
  createIngredient: (v: IngredientFormValues) => http.post<Ingredient>('/inventory/ingredients', v),
  updateIngredient: (id: string, v: IngredientFormValues) =>
    http.patch<Ingredient>(`/inventory/ingredients/${id}`, v),
  adjust: (v: AdjustmentFormValues) =>
    http.post<{ number: string; onHand: number }>('/inventory/adjustments', v),
  transfers: list<TransferRow>('/inventory/transfers'),
  createTransfer: (v: TransferFormValues & { send: boolean }) =>
    http.post<StockTransfer>('/inventory/transfers', v),
  transferAction: (
    id: string,
    action: 'send' | 'receive' | 'cancel',
    body?: { lines: { ingredientId: string; receivedQty: number }[] },
  ) => http.post<StockTransfer>(`/inventory/transfers/${id}/${action}`, body ?? {}),
  usage: (from?: string, to?: string) =>
    http.get<UsageReport>('/inventory/usage', { params: toSearchParams({ from, to }) }),
  alerts: () => http.get<StockAlert[]>('/inventory/alerts'),
  markAlertsRead: (ids?: string[]) =>
    http.post<{ read: number }>('/inventory/alerts/read', { ids }),
}

export const stockCountApi = {
  list: list<StockCountListRow>('/stock-counts'),
  get: (id: string) => http.get<StockCountDetail>(`/stock-counts/${id}`),
  create: (v: CountFormValues) => http.post<StockCount>('/stock-counts', v),
  saveLines: (
    id: string,
    lines: { ingredientId: string; storeId: string; countedQty: number | null }[],
  ) => http.patch<StockCountRow>(`/stock-counts/${id}/lines`, { lines }),
  action: (id: string, action: 'submit' | 'approve' | 'reopen' | 'cancel') =>
    http.post<StockCountRow>(`/stock-counts/${id}/${action}`),
}

export const wasteApi = {
  list: list<WasteRow>('/waste'),
  report: (from: string, to: string) =>
    http.get<WasteReport>('/waste/report', {
      params: toSearchParams({ dateFrom: from, dateTo: to }),
    }),
  create: (v: WasteFormValues) => http.post<WasteRow>('/waste', v),
}

export const suppliersApi = {
  list: list<SupplierRow>('/suppliers'),
  get: (id: string) =>
    http.get<{ supplier: SupplierRow; ingredients: SuppliedIngredient[] }>(`/suppliers/${id}`),
  create: (v: SupplierFormValues) => http.post<SupplierRow>('/suppliers', v),
  update: (id: string, v: SupplierFormValues) => http.patch<SupplierRow>(`/suppliers/${id}`, v),
  statement: (id: string, from: string, to: string) =>
    http.get<SupplierStatement>(`/suppliers/${id}/statement`, {
      params: toSearchParams({ from, to }),
    }),
}

export const purchasingApi = {
  reorder: () => http.get<ReorderSuggestion[]>('/purchasing/reorder'),
  draftFromReorder: (lines: { ingredientId: string; qty: number; supplierId: string | null }[]) =>
    http.post<PurchaseOrderRow[]>('/purchasing/reorder/draft', { lines }),
  orders: list<PurchaseOrderRow>('/purchasing/orders'),
  order: (id: string) => http.get<PurchaseOrderDetail>(`/purchasing/orders/${id}`),
  createOrder: (v: PoFormValues) => http.post<PurchaseOrderRow>('/purchasing/orders', v),
  updateOrder: (id: string, v: PoFormValues) =>
    http.patch<PurchaseOrderRow>(`/purchasing/orders/${id}`, v),
  orderAction: (
    id: string,
    action: 'send' | 'approve' | 'reject' | 'resend' | 'cancel',
    via?: 'email' | 'whatsapp',
  ) => http.post<PoActionResult>(`/purchasing/orders/${id}/${action}`, { via }),
  receipts: list<GoodsReceiptRow>('/purchasing/receipts'),
  receipt: (id: string) =>
    http.get<GoodsReceipt & { receivedByName: string }>(`/purchasing/receipts/${id}`),
  receive: (v: GrnFormValues & { poId: string | null; supplierId?: string; storeId?: string }) =>
    http.post<GoodsReceiptResult>('/purchasing/receipts', v),
  invoices: list<SupplierInvoiceRow>('/purchasing/invoices'),
  createInvoice: (v: InvoiceFormValues) => http.post<SupplierInvoiceRow>('/purchasing/invoices', v),
  payments: list<SupplierPaymentRow>('/purchasing/payments'),
  createPayment: (v: PaymentFormValues) => http.post<SupplierPayment>('/purchasing/payments', v),
  returns: list<SupplierReturnRow>('/purchasing/returns'),
  createReturn: (v: ReturnFormValues) => http.post<SupplierReturn>('/purchasing/returns', v),
}
