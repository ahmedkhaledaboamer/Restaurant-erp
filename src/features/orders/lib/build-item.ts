/**
 * Builds an order line from the menu: prices are always re-read from the menu (snapshot),
 * never trusted from the caller. Shared by the mock server and the offline POS.
 */
import {
  findSize,
  type PricingSettings,
  type Selections,
  unitPrice,
} from '@/features/cart/lib/pricing'
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import type {
  Actor,
  Discount,
  Fulfilment,
  Order,
  OrderItem,
  PosOrderStatus,
} from '../schemas/order.schema'
import type { OrderListRow } from '../schemas/ops.schema'
import { computeOrderTotals, settledMethod } from './order-totals'

export interface ItemRequest {
  itemId: string
  sizeId: string | null
  modifiers: Selections
  quantity: number
  note?: string
  allergy?: boolean
  seat?: number | null
  course?: number | null
  discount?: Discount | null
}

let counter = 0
export const itemId = () =>
  `oi_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

export function makeItem(
  menuItem: MenuItem,
  req: ItemRequest,
  fulfilment: Fulfilment,
  opts: { round: number; sentAt: string | null; actor: Actor | null; id?: string },
): OrderItem {
  const selections = req.modifiers ?? {}
  const size = findSize(menuItem, req.sizeId)
  return {
    id: opts.id ?? itemId(),
    itemId: menuItem.id,
    code: menuItem.code,
    nameEn: menuItem.nameEn,
    nameAr: menuItem.nameAr,
    sizeId: size?.id ?? null,
    sizeNameEn: size?.nameEn ?? null,
    sizeNameAr: size?.nameAr ?? null,
    modifiers: menuItem.modifierGroups.flatMap((g) =>
      (selections[g.id] ?? []).flatMap((optionId) => {
        const o = g.options.find((x) => x.id === optionId)
        return o
          ? [{ groupId: g.id, optionId, nameEn: o.nameEn, nameAr: o.nameAr, price: o.price }]
          : []
      }),
    ),
    quantity: Math.max(1, Math.min(99, Math.floor(req.quantity))),
    unitPrice: unitPrice(menuItem, req.sizeId, selections, fulfilment),
    note: (req.note ?? '').trim().slice(0, 140),
    allergy: Boolean(req.allergy),
    seat: req.seat ?? null,
    course: req.course ?? null,
    station: menuItem.station,
    prepMinutes: menuItem.prepMinutes,
    kitchenStatus: 'new',
    round: opts.round,
    discount: req.discount ?? null,
    paidQuantity: 0,
    sentAt: opts.sentAt,
    startedAt: null,
    readyAt: null,
    servedAt: null,
    voidReason: null,
    voidedBy: null,
    voidedAt: null,
    addedBy: opts.actor,
  }
}

const EMPTY_TOTALS: Order['totals'] = {
  itemCount: 0,
  subtotal: 0,
  itemDiscounts: 0,
  orderDiscount: 0,
  discount: 0,
  serviceCharge: 0,
  serviceChargeRate: 0,
  deliveryFee: 0,
  vat: 0,
  vatRate: 5,
  vatIncluded: true,
  total: 0,
  paid: 0,
  tips: 0,
  refunded: 0,
  due: 0,
}

export function blankOrder(
  base: Pick<Order, 'id' | 'number' | 'branchId' | 'type' | 'source' | 'fulfilment' | 'createdAt'> &
    Partial<Order>,
): Order {
  return {
    aggregatorRef: null,
    tableId: null,
    tableNumber: null,
    guests: 1,
    customer: null,
    address: null,
    waiter: null,
    cashier: null,
    shiftId: null,
    status: 'open',
    heldAt: null,
    notes: '',
    items: [],
    payments: [],
    refunds: [],
    discount: null,
    promoCode: null,
    promoDiscount: 0,
    deliveryFee: 0,
    delivery: null,
    totals: EMPTY_TOTALS,
    scheduledFor: null,
    estimatedAt: null,
    pickedUpAt: null,
    cancelReason: null,
    updatedAt: base.createdAt,
    sentAt: null,
    paidAt: null,
    cancelledAt: null,
    autopilot: false,
    offline: false,
    rating: null,
    pointsEarned: 0,
    customerPayment: null,
    ...base,
  }
}

/** Status from the money and the kitchen: paid → partially paid → sent → open. */
export function deriveStatus(order: Order): PosOrderStatus {
  if (order.status === 'cancelled') return 'cancelled'
  const active = order.items.filter((i) => i.kitchenStatus !== 'voided')
  const { paid, due } = order.totals
  if (paid > 0 && due <= 0 && active.length > 0) return 'paid'
  if (paid > 0) return 'partially_paid'
  if (active.some((i) => i.round > 0)) return 'sent_to_kitchen'
  return 'open'
}

/** Recomputes totals and status; stamps paidAt the moment the order becomes paid. */
export function finalizeOrder(order: Order, settings: PricingSettings, now: Date = new Date()) {
  order.totals = computeOrderTotals(order, settings)
  const before = order.status
  order.status = deriveStatus(order)
  if (order.status === 'paid' && before !== 'paid') {
    order.paidAt = now.toISOString()
    order.heldAt = null
  }
  if (order.status !== 'paid') order.paidAt = null
  return order
}

/** The list/detail shape of an order (counts and the settled payment method). */
export function toOrderRow(order: Order): OrderListRow {
  return {
    ...order,
    itemsCount: order.items
      .filter((i) => i.kitchenStatus !== 'voided')
      .reduce((n, i) => n + i.quantity, 0),
    paymentMethod: settledMethod(order),
    hasVoids: order.items.some((i) => i.kitchenStatus === 'voided'),
  }
}
