import { z } from 'zod'
import { purchaseUnitSchema } from '@/features/inventory/schemas/inventory.schema'

/* ─── Purchase orders ───────────────────────────────────────────────────── */

export const PO_STATUSES = [
  'draft',
  'pendingApproval',
  'sent',
  'partiallyReceived',
  'received',
  'cancelled',
] as const
export type PoStatus = (typeof PO_STATUSES)[number]

export const poLineSchema = z.object({
  id: z.string(),
  ingredientId: z.string(),
  purchaseUnit: purchaseUnitSchema,
  /** Stock units per purchase unit (copied from the ingredient) */
  factor: z.number().positive(),
  /** Purchase units */
  qty: z.number().positive(),
  /** AED per purchase unit, excl. VAT */
  unitPrice: z.number().min(0),
  /** Purchase units received so far */
  receivedQty: z.number().min(0),
})
export type PoLine = z.infer<typeof poLineSchema>

export const purchaseOrderSchema = z.object({
  id: z.string(),
  number: z.string(),
  supplierId: z.string(),
  branchId: z.string(),
  /** Store the goods are delivered to */
  storeId: z.string(),
  status: z.enum(PO_STATUSES),
  orderDate: z.string(),
  expectedDate: z.string(),
  lines: z.array(poLineSchema),
  notes: z.string(),
  vatRate: z.number(),
  subtotal: z.number(),
  vat: z.number(),
  total: z.number(),
  createdBy: z.string(),
  approvedBy: z.string().nullable(),
  approvedAt: z.string().nullable(),
  sentAt: z.string().nullable(),
  sentVia: z.enum(['email', 'whatsapp']).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type PurchaseOrder = z.infer<typeof purchaseOrderSchema>

export interface PurchaseOrderRow extends PurchaseOrder {
  supplierNameEn: string
  supplierNameAr: string
  linesCount: number
}

export const poFormSchema = z.object({
  supplierId: z.string().min(1, 'validation.required'),
  storeId: z.string().min(1, 'validation.required'),
  expectedDate: z.string().min(1, 'validation.required'),
  notes: z.string().max(300),
  lines: z
    .array(
      z.object({
        id: z.string(),
        ingredientId: z.string().min(1, 'validation.required'),
        qty: z.coerce.number().positive('validation.positive'),
        unitPrice: z.coerce.number().min(0, 'validation.nonNegative'),
      }),
    )
    .min(1, 'validation.linesRequired'),
})
export type PoFormValues = z.infer<typeof poFormSchema>

export interface ReorderSuggestion {
  ingredientId: string
  nameEn: string
  nameAr: string
  sku: string
  baseUnit: 'g' | 'ml' | 'piece'
  onHand: number
  minStock: number
  /** Already on open purchase orders, stock units */
  onOrder: number
  purchaseUnit: z.infer<typeof purchaseUnitSchema>
  factor: number
  /** Purchase units */
  suggestedQty: number
  lastPrice: number
  supplierId: string | null
  supplierNameEn: string | null
  supplierNameAr: string | null
}

/* ─── Goods receipts ────────────────────────────────────────────────────── */

export const grnLineSchema = z.object({
  poLineId: z.string().nullable(),
  ingredientId: z.string(),
  purchaseUnit: purchaseUnitSchema,
  factor: z.number(),
  /** Ordered purchase units (0 when receiving without a PO) */
  orderedQty: z.number(),
  /** Purchase units delivered, damaged ones included */
  receivedQty: z.number().min(0),
  damagedQty: z.number().min(0),
  /** AED per purchase unit actually charged (excl. VAT) */
  unitPrice: z.number().min(0),
  poPrice: z.number().nullable(),
  expiryDate: z.string().nullable(),
})
export type GrnLine = z.infer<typeof grnLineSchema>

export const goodsReceiptSchema = z.object({
  id: z.string(),
  number: z.string(),
  poId: z.string().nullable(),
  poNumber: z.string().nullable(),
  supplierId: z.string(),
  storeId: z.string(),
  receivedAt: z.string(),
  receivedBy: z.string(),
  supplierRef: z.string(),
  lines: z.array(grnLineSchema),
  subtotal: z.number(),
  vat: z.number(),
  total: z.number(),
  invoiceId: z.string().nullable(),
  note: z.string(),
})
export type GoodsReceipt = z.infer<typeof goodsReceiptSchema>

export const grnFormSchema = z.object({
  supplierRef: z.string().trim().max(40),
  note: z.string().max(300),
  lines: z.array(
    z
      .object({
        poLineId: z.string().nullable(),
        ingredientId: z.string(),
        receivedQty: z.coerce.number().min(0, 'validation.nonNegative'),
        damagedQty: z.coerce.number().min(0, 'validation.nonNegative'),
        unitPrice: z.coerce.number().min(0, 'validation.nonNegative'),
        expiryDate: z.string().nullable(),
      })
      .refine((l) => l.damagedQty <= l.receivedQty, {
        path: ['damagedQty'],
        message: 'validation.damagedAboveReceived',
      }),
  ),
})
export type GrnFormValues = z.infer<typeof grnFormSchema>

/* ─── Invoices, payments, returns ───────────────────────────────────────── */

export const INVOICE_STATUSES = ['unpaid', 'partiallyPaid', 'paid', 'overdue'] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]

export const supplierInvoiceSchema = z.object({
  id: z.string(),
  /** The supplier's invoice number */
  number: z.string(),
  supplierId: z.string(),
  grnIds: z.array(z.string()),
  invoiceDate: z.string(),
  dueDate: z.string(),
  subtotal: z.number(),
  vat: z.number(),
  total: z.number(),
  paid: z.number(),
  createdAt: z.string(),
})
export type SupplierInvoice = z.infer<typeof supplierInvoiceSchema>

export interface SupplierInvoiceRow extends SupplierInvoice {
  status: InvoiceStatus
  balance: number
  supplierNameEn: string
  supplierNameAr: string
}

export const invoiceFormSchema = z.object({
  number: z.string().trim().min(2, 'validation.minChars2').max(30),
  supplierId: z.string().min(1, 'validation.required'),
  grnIds: z.array(z.string()).min(1, 'validation.grnRequired'),
  invoiceDate: z.string().min(1, 'validation.required'),
  dueDate: z.string().min(1, 'validation.required'),
})
export type InvoiceFormValues = z.infer<typeof invoiceFormSchema>

export const PAYMENT_METHODS = ['cash', 'bankTransfer', 'cheque'] as const
export type SupplierPaymentMethod = (typeof PAYMENT_METHODS)[number]

export const supplierPaymentSchema = z.object({
  id: z.string(),
  number: z.string(),
  supplierId: z.string(),
  date: z.string(),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string(),
  amount: z.number().positive(),
  allocations: z.array(z.object({ invoiceId: z.string(), amount: z.number() })),
  createdBy: z.string(),
  createdAt: z.string(),
})
export type SupplierPayment = z.infer<typeof supplierPaymentSchema>

export interface SupplierPaymentRow extends SupplierPayment {
  supplierNameEn: string
  supplierNameAr: string
}

export const paymentFormSchema = z.object({
  supplierId: z.string().min(1, 'validation.required'),
  date: z.string().min(1, 'validation.required'),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(40),
  allocations: z
    .array(z.object({ invoiceId: z.string(), amount: z.coerce.number().min(0) }))
    .refine((a) => a.some((x) => x.amount > 0), 'validation.amountRequired'),
})
export type PaymentFormValues = z.infer<typeof paymentFormSchema>

export const RETURN_REASONS = ['damaged', 'expired', 'wrongItem', 'quality'] as const
export type ReturnReason = (typeof RETURN_REASONS)[number]

export const supplierReturnSchema = z.object({
  id: z.string(),
  number: z.string(),
  supplierId: z.string(),
  storeId: z.string(),
  date: z.string(),
  reason: z.enum(RETURN_REASONS),
  note: z.string(),
  lines: z.array(
    z.object({
      ingredientId: z.string(),
      /** Stock units */
      qty: z.number().positive(),
      /** AED per stock unit */
      unitCost: z.number(),
    }),
  ),
  subtotal: z.number(),
  vat: z.number(),
  total: z.number(),
  createdBy: z.string(),
  createdAt: z.string(),
})
export type SupplierReturn = z.infer<typeof supplierReturnSchema>

export interface SupplierReturnRow extends SupplierReturn {
  supplierNameEn: string
  supplierNameAr: string
}

export const returnFormSchema = z.object({
  supplierId: z.string().min(1, 'validation.required'),
  storeId: z.string().min(1, 'validation.required'),
  reason: z.enum(RETURN_REASONS),
  note: z.string().max(200),
  lines: z
    .array(
      z.object({
        ingredientId: z.string().min(1, 'validation.required'),
        qty: z.coerce.number().positive('validation.positive'),
        unit: z.enum(['g', 'kg', 'ml', 'l', 'piece']),
      }),
    )
    .min(1, 'validation.linesRequired'),
})
export type ReturnFormValues = z.infer<typeof returnFormSchema>

export interface PurchaseOrderDetail extends PurchaseOrderRow {
  createdByName: string
  approvedByName: string
  approvalRequired: boolean
  receipts: GoodsReceipt[]
}

export interface PoMessage {
  via: 'email' | 'whatsapp'
  to: string
  text: string
}

export interface PoActionResult {
  order: PurchaseOrderRow
  message: PoMessage | null
}

export interface GoodsReceiptRow extends GoodsReceipt {
  supplierNameEn: string
  supplierNameAr: string
  receivedByName: string
  priceChanges: number
  damaged: number
}

export interface GoodsReceiptResult {
  receipt: GoodsReceipt
  priceChanges: { ingredientId: string; before: number; after: number; pct: number | null }[]
}
