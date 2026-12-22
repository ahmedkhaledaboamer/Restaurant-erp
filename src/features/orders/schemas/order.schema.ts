/**
 * The shared order model for operations (POS, tables, waiter, KDS, orders list, reports).
 * Storefront orders (Phase 2) are stored in the same shape; the customer tracking page reads
 * a projection of it. Money is in AED with 2 decimals; every calculation goes through
 * `features/cart/lib/pricing.ts` (integer fils internally).
 */
import { z } from 'zod'

/* ─── Vocabularies ──────────────────────────────────────────────────────── */

export const POS_ORDER_TYPES = ['dine_in', 'takeaway', 'delivery', 'online', 'aggregator'] as const
export const posOrderTypeSchema = z.enum(POS_ORDER_TYPES)
export type PosOrderType = z.infer<typeof posOrderTypeSchema>

/** How the food leaves the kitchen — drives pricing (delivery prices, service charge). */
export const FULFILMENTS = ['dineIn', 'pickup', 'delivery'] as const
export const fulfilmentSchema = z.enum(FULFILMENTS)
export type Fulfilment = z.infer<typeof fulfilmentSchema>

export const AGGREGATORS = ['talabat', 'deliveroo', 'careem', 'noon'] as const
export const aggregatorSchema = z.enum(AGGREGATORS)
export type Aggregator = z.infer<typeof aggregatorSchema>

export const ORDER_SOURCES = ['pos', 'waiter', 'qr', 'web', 'phone', ...AGGREGATORS] as const
export const orderSourceSchema = z.enum(ORDER_SOURCES)
export type OrderSource = z.infer<typeof orderSourceSchema>

export const POS_ORDER_STATUSES = [
  'open',
  'sent_to_kitchen',
  'partially_paid',
  'paid',
  'cancelled',
] as const
export const posOrderStatusSchema = z.enum(POS_ORDER_STATUSES)
export type PosOrderStatus = z.infer<typeof posOrderStatusSchema>

export const KITCHEN_STATUSES = ['new', 'preparing', 'ready', 'served', 'voided'] as const
export const kitchenStatusSchema = z.enum(KITCHEN_STATUSES)
export type KitchenStatus = z.infer<typeof kitchenStatusSchema>

export const STATIONS = ['grill', 'cold', 'drinks', 'desserts'] as const
export const stationSchema = z.enum(STATIONS)
export type Station = z.infer<typeof stationSchema>

export const PAYMENT_METHODS = ['cash', 'card', 'online', 'split'] as const
export const paymentMethodSchema = z.enum(PAYMENT_METHODS)
export type OpsPaymentMethod = z.infer<typeof paymentMethodSchema>
/** A single tender is always cash, card or online; "split" labels an order paid with several. */
export type TenderMethod = Exclude<OpsPaymentMethod, 'split'>

export const DELIVERY_STATUSES = ['pending', 'assigned', 'out', 'delivered'] as const
export const deliveryStatusSchema = z.enum(DELIVERY_STATUSES)
export type DeliveryStatus = z.infer<typeof deliveryStatusSchema>

export const discountSchema = z.object({
  type: z.enum(['percent', 'amount']),
  /** Percent (10 = 10 %) or AED */
  value: z.number().min(0),
  reason: z.string(),
  approvedBy: z.string().nullable().default(null),
})
export type Discount = z.infer<typeof discountSchema>

const actorSchema = z.object({ id: z.string(), name: z.string() })
export type Actor = z.infer<typeof actorSchema>

/* ─── Items ─────────────────────────────────────────────────────────────── */

export const orderItemModifierSchema = z.object({
  groupId: z.string(),
  optionId: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  price: z.number(),
})
export type OrderItemModifier = z.infer<typeof orderItemModifierSchema>

export const orderItemSchema = z.object({
  id: z.string(),
  itemId: z.string(),
  code: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  sizeId: z.string().nullable(),
  sizeNameEn: z.string().nullable(),
  sizeNameAr: z.string().nullable(),
  modifiers: z.array(orderItemModifierSchema),
  quantity: z.number().int().positive(),
  /** Price snapshot (size + modifiers) at the moment the item was ordered */
  unitPrice: z.number(),
  note: z.string(),
  /** The note is an allergy warning (highlighted in red on tickets) */
  allergy: z.boolean(),
  seat: z.number().int().nullable(),
  course: z.number().int().nullable(),
  station: stationSchema,
  prepMinutes: z.number(),
  kitchenStatus: kitchenStatusSchema,
  /** Kitchen round (KOT number within the order); 0 = not sent yet */
  round: z.number().int(),
  discount: discountSchema.nullable(),
  /** Quantity already settled by a split-by-items payment */
  paidQuantity: z.number().int(),
  sentAt: z.string().nullable(),
  startedAt: z.string().nullable(),
  readyAt: z.string().nullable(),
  servedAt: z.string().nullable(),
  voidReason: z.string().nullable(),
  voidedBy: actorSchema.nullable(),
  voidedAt: z.string().nullable(),
  addedBy: actorSchema.nullable(),
})
export type OrderItem = z.infer<typeof orderItemSchema>

/* ─── Payments & refunds ────────────────────────────────────────────────── */

export const paymentSchema = z.object({
  id: z.string(),
  method: z.enum(['cash', 'card', 'online']),
  /** Applied to the bill (excludes the tip and the change) */
  amount: z.number(),
  tip: z.number(),
  /** Cash handed over by the guest */
  tendered: z.number(),
  changeGiven: z.number(),
  cardLast4: z.string().nullable(),
  reference: z.string().nullable(),
  /** "Guest 2 of 4", "Seat 1", "Items"… */
  splitLabel: z.string().nullable(),
  items: z.array(z.object({ itemId: z.string(), quantity: z.number().int() })).nullable(),
  createdAt: z.string(),
  by: actorSchema,
  shiftId: z.string().nullable(),
  /** Created while offline and replayed later */
  offline: z.boolean(),
})
export type Payment = z.infer<typeof paymentSchema>

export const refundSchema = z.object({
  id: z.string(),
  amount: z.number(),
  method: z.enum(['cash', 'card', 'online']),
  /** Null = the whole order */
  items: z
    .array(z.object({ itemId: z.string(), quantity: z.number().int(), amount: z.number() }))
    .nullable(),
  reason: z.string(),
  approvedBy: actorSchema,
  by: actorSchema,
  createdAt: z.string(),
  shiftId: z.string().nullable(),
})
export type Refund = z.infer<typeof refundSchema>

/* ─── Totals ────────────────────────────────────────────────────────────── */

export const orderTotalsSchema = z.object({
  itemCount: z.number(),
  /** Menu prices × quantities, voided items excluded */
  subtotal: z.number(),
  itemDiscounts: z.number(),
  /** Manual order discount + promo code */
  orderDiscount: z.number(),
  /** itemDiscounts + orderDiscount */
  discount: z.number(),
  serviceCharge: z.number(),
  serviceChargeRate: z.number(),
  deliveryFee: z.number(),
  vat: z.number(),
  vatRate: z.number(),
  vatIncluded: z.boolean(),
  total: z.number(),
  paid: z.number(),
  tips: z.number(),
  refunded: z.number(),
  /** Still to pay (never negative) */
  due: z.number(),
})
export type OrderTotals = z.infer<typeof orderTotalsSchema>

/* ─── Order ─────────────────────────────────────────────────────────────── */

export const orderAddressSchema = z.object({
  zoneId: z.string(),
  building: z.string(),
  apartment: z.string(),
  street: z.string(),
  landmark: z.string(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  label: z.string(),
})
export type OrderAddress = z.infer<typeof orderAddressSchema>

export const orderDeliverySchema = z.object({
  status: deliveryStatusSchema,
  driverId: z.string().nullable(),
  driverName: z.string().nullable(),
  assignedAt: z.string().nullable(),
  outAt: z.string().nullable(),
  deliveredAt: z.string().nullable(),
})
export type OrderDelivery = z.infer<typeof orderDeliverySchema>

export const orderSchema = z.object({
  id: z.string(),
  number: z.string(),
  branchId: z.string(),
  type: posOrderTypeSchema,
  source: orderSourceSchema,
  fulfilment: fulfilmentSchema,
  aggregatorRef: z.string().nullable(),
  tableId: z.string().nullable(),
  tableNumber: z.number().nullable(),
  guests: z.number().int(),
  customer: z.object({ id: z.string().nullable(), name: z.string(), phone: z.string() }).nullable(),
  address: orderAddressSchema.nullable(),
  waiter: actorSchema.nullable(),
  cashier: actorSchema.nullable(),
  shiftId: z.string().nullable(),
  status: posOrderStatusSchema,
  /** Parked by the cashier; shows in "Recall held orders" */
  heldAt: z.string().nullable(),
  notes: z.string(),
  items: z.array(orderItemSchema),
  payments: z.array(paymentSchema),
  refunds: z.array(refundSchema),
  discount: discountSchema.nullable(),
  promoCode: z.string().nullable(),
  /** Promo discount, fixed when the order was placed */
  promoDiscount: z.number(),
  deliveryFee: z.number(),
  delivery: orderDeliverySchema.nullable(),
  totals: orderTotalsSchema,
  scheduledFor: z.string().nullable(),
  estimatedAt: z.string().nullable(),
  pickedUpAt: z.string().nullable(),
  cancelReason: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  sentAt: z.string().nullable(),
  paidAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  /** Storefront orders: the demo kitchen advances them until a staff member touches them */
  autopilot: z.boolean(),
  /** Created on a POS that was offline; synced later */
  offline: z.boolean(),
  /** Customer-facing extras (storefront) */
  rating: z
    .object({
      food: z.number(),
      service: z.number(),
      comment: z.string(),
      createdAt: z.string(),
    })
    .nullable(),
  pointsEarned: z.number(),
  /** Payment the customer chose online (cash/card on delivery, or paid online) */
  customerPayment: z.enum(['cash', 'card', 'online']).nullable(),
})
export type Order = z.infer<typeof orderSchema>

/* ─── Events (the stream every screen listens to) ───────────────────────── */

export const ORDER_EVENT_TYPES = [
  'created',
  'itemsAdded',
  'sent',
  'itemStatus',
  'bumped',
  'recalled',
  'served',
  'itemVoided',
  'discounted',
  'held',
  'paid',
  'refunded',
  'cancelled',
  'moved',
  'merged',
  'split',
  'driverAssigned',
  'outForDelivery',
  'delivered',
  'pickedUp',
  'tableCall',
  'tableCleaned',
  'itemAvailability',
] as const
export const orderEventTypeSchema = z.enum(ORDER_EVENT_TYPES)
export type OrderEventType = z.infer<typeof orderEventTypeSchema>

export const orderEventSchema = z.object({
  id: z.string(),
  /** Monotonic cursor */
  seq: z.number(),
  type: orderEventTypeSchema,
  at: z.string(),
  branchId: z.string().nullable(),
  orderId: z.string().nullable(),
  orderNumber: z.string().nullable(),
  tableNumber: z.number().nullable(),
  actor: actorSchema.nullable(),
  /** Event-specific details (item names, station, amount…) */
  data: z.record(z.unknown()),
})
export type OrderEvent = z.infer<typeof orderEventSchema>

export interface OrderEventsPage {
  events: OrderEvent[]
  cursor: number
}

/* ─── Requests ──────────────────────────────────────────────────────────── */

export const newItemSchema = z.object({
  itemId: z.string(),
  sizeId: z.string().nullable(),
  modifiers: z.record(z.array(z.string())),
  quantity: z.number().int().min(1).max(99),
  note: z.string().max(140),
  allergy: z.boolean(),
  seat: z.number().int().nullable(),
  course: z.number().int().nullable(),
  discount: discountSchema.nullable(),
})
export type NewItem = z.infer<typeof newItemSchema>

export interface CreateOrderRequest {
  /** Client-generated id: makes offline replays idempotent */
  clientId: string
  branchId: string
  type: PosOrderType
  source: OrderSource
  aggregatorRef: string | null
  tableId: string | null
  guests: number
  customer: { id: string | null; name: string; phone: string } | null
  address: OrderAddress | null
  driverId: string | null
  notes: string
  items: NewItem[]
  discount: Discount | null
  /** true = KOT now; false = hold (parked, not sent) */
  send: boolean
  approvalId: string | null
  createdAt?: string
  offline?: boolean
}

export interface TenderInput {
  method: 'cash' | 'card' | 'online'
  amount: number
  tip: number
  tendered: number
  cardLast4: string | null
  splitLabel: string | null
  items: { itemId: string; quantity: number }[] | null
}

export interface PayRequest {
  clientId: string
  tenders: TenderInput[]
  offline?: boolean
  createdAt?: string
}

export interface RefundRequest {
  items: { itemId: string; quantity: number }[] | null
  reason: string
  method: 'cash' | 'card' | 'online'
  approvalId: string
}

export interface VoidItemRequest {
  quantity: number
  reason: string
  approvalId: string | null
}

/* ─── Helpers ───────────────────────────────────────────────────────────── */

export const fulfilmentFor = (type: PosOrderType, hint: Fulfilment = 'pickup'): Fulfilment =>
  type === 'dine_in'
    ? 'dineIn'
    : type === 'takeaway'
      ? 'pickup'
      : type === 'delivery' || type === 'aggregator'
        ? 'delivery'
        : hint

export const activeItems = (order: Pick<Order, 'items'>) =>
  order.items.filter((i) => i.kitchenStatus !== 'voided')

export const isOrderClosed = (order: Pick<Order, 'status'>) =>
  order.status === 'paid' || order.status === 'cancelled'

export const VOID_REASONS = [
  'customerChanged',
  'wrongItem',
  'kitchenError',
  'tooLong',
  'other',
] as const
export const DISCOUNT_REASONS = [
  'loyalGuest',
  'complaint',
  'staffMeal',
  'manager',
  'other',
] as const
export const REFUND_REASONS = ['quality', 'wrongOrder', 'missingItem', 'late', 'other'] as const
export const CANCEL_REASONS = ['customerLeft', 'duplicate', 'testOrder', 'other'] as const
