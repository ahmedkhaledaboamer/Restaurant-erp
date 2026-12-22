/**
 * Storefront ↔ operations bridge. Customer orders are stored in the shared order model
 * (so POS, KDS, tables and reports see them); the tracking page reads a projection.
 */
import { calculateTotals, type PricingSettings } from '@/features/cart/lib/pricing'
import type { Address } from '@/features/customer-account/schemas/customer.schema'
import type {
  DeliveryZone,
  MenuItem,
  OrderType,
  Promo,
  PublicBranch,
} from '@/features/customer-menu/schemas/menu.schema'
import type {
  CustomerOrder,
  OrderStatus,
  PaymentMethod,
  PlaceOrderLine,
} from '@/features/order-tracking/schemas/order.schema'
import type {
  Order,
  OrderAddress,
  OrderItem,
  Payment,
} from '@/features/orders/schemas/order.schema'
import { blankOrder, buildItems, finalizeOrder, type ItemProblem } from './builders'

const MIN = 60_000

/** Seconds after an item reaches the kitchen (demo speed) — used by the autopilot. */
export const ITEM_TIMELINE = { preparing: 15, ready: 50, served: 75 }
/** Seconds after the kitchen starts for the hand-over steps. */
export const HANDOVER_TIMELINE = { pickedUp: 120, outForDelivery: 80, delivered: 140 }

/** Scheduled orders reach the kitchen ~25 minutes before the slot. */
export function kitchenStartFor(createdAt: string, scheduledFor: string | null) {
  const created = new Date(createdAt)
  if (!scheduledFor) return created
  const start = new Date(new Date(scheduledFor).getTime() - 25 * MIN)
  return start > created ? start : created
}

export function estimateFor(fulfilment: OrderType, createdAt: string, scheduledFor: string | null) {
  const seconds =
    fulfilment === 'delivery'
      ? HANDOVER_TIMELINE.delivered
      : fulfilment === 'pickup'
        ? HANDOVER_TIMELINE.pickedUp
        : ITEM_TIMELINE.served
  return new Date(kitchenStartFor(createdAt, scheduledFor).getTime() + seconds * 1000).toISOString()
}

const CUSTOMER_ACTOR = { id: 'customer', name: 'Customer' }

export interface StorefrontOrderInput {
  id: string
  number: string
  now: Date
  menu: MenuItem[]
  settings: PricingSettings
  branchId: string
  orderType: OrderType
  table: { id: string; number: number } | null
  lines: PlaceOrderLine[]
  promo: Promo | null
  zone: DeliveryZone | null
  scheduledFor: string | null
  address: OrderAddress | null
  contact: { name: string; phone: string }
  customerId: string | null
  paymentMethod: PaymentMethod
  cardLast4: string | null
  kitchenNote: string
  checkAvailability?: boolean
}

export const onlinePayment = (
  amount: number,
  at: string,
  cardLast4: string | null,
  method: Payment['method'] = 'online',
): Payment => ({
  id: `pay_${Math.random().toString(36).slice(2, 10)}`,
  method,
  amount,
  tip: 0,
  tendered: amount,
  changeGiven: 0,
  cardLast4,
  reference:
    method === 'online' ? `PG-${Math.random().toString(36).slice(2, 8).toUpperCase()}` : null,
  splitLabel: null,
  items: null,
  createdAt: at,
  by: CUSTOMER_ACTOR,
  shiftId: null,
  offline: false,
})

/** Items of a storefront round, re-priced and ready for the kitchen. */
export function storefrontItems(
  input: Pick<
    StorefrontOrderInput,
    'menu' | 'lines' | 'orderType' | 'now' | 'scheduledFor' | 'checkAvailability'
  >,
  round: number,
  createdAt: string,
): { items: OrderItem[]; problems: ItemProblem[] } {
  const sentAt = kitchenStartFor(createdAt, input.scheduledFor).toISOString()
  return buildItems(
    input.menu,
    input.lines.map((l) => ({ ...l, note: l.note ?? '' })),
    input.orderType,
    input.scheduledFor ? new Date(input.scheduledFor) : input.now,
    { round, sentAt, actor: null, checkAvailability: input.checkAvailability },
  )
}

export function createStorefrontOrder(input: StorefrontOrderInput) {
  const createdAt = input.now.toISOString()
  const { items, problems } = storefrontItems(input, 1, createdAt)
  // The storefront's own totals decide the promo discount and the delivery fee
  const cart = calculateTotals({
    lines: items,
    orderType: input.orderType,
    settings: input.settings,
    promo: input.promo,
    zone: input.zone,
    now: input.now,
  })
  const fulfilment = input.orderType
  const order = blankOrder({
    id: input.id,
    number: input.number,
    branchId: input.branchId,
    type: input.orderType === 'dineIn' ? 'dine_in' : 'online',
    source: input.orderType === 'dineIn' ? 'qr' : 'web',
    fulfilment,
    createdAt,
    tableId: input.table?.id ?? null,
    tableNumber: input.table?.number ?? null,
    guests: input.orderType === 'dineIn' ? 2 : 1,
    customer:
      input.contact.name || input.customerId
        ? { id: input.customerId, name: input.contact.name, phone: input.contact.phone }
        : null,
    address: input.address,
    items,
    notes: input.kitchenNote,
    promoCode: input.promo && cart.promoStatus === 'applied' ? input.promo.code : null,
    promoDiscount: cart.discount,
    deliveryFee: cart.deliveryFee,
    delivery:
      fulfilment === 'delivery'
        ? {
            status: 'pending',
            driverId: null,
            driverName: null,
            assignedAt: null,
            outAt: null,
            deliveredAt: null,
          }
        : null,
    scheduledFor: input.scheduledFor,
    estimatedAt: estimateFor(fulfilment, createdAt, input.scheduledFor),
    sentAt: items[0]?.sentAt ?? createdAt,
    autopilot: true,
    customerPayment: input.paymentMethod,
  })
  finalizeOrder(order, input.settings, input.now)
  if (input.paymentMethod === 'online') {
    order.payments.push(onlinePayment(order.totals.total, createdAt, input.cardLast4))
    finalizeOrder(order, input.settings, input.now)
  }
  return { order, problems, cart }
}

/* ─── Projection for the customer tracking page ─────────────────────────── */

const RANK = { new: 0, preparing: 1, ready: 2, served: 3, voided: -1 } as const

/** Customer-facing status, derived from the kitchen and hand-over state. */
export function customerStatus(order: Order): OrderStatus {
  if (order.status === 'cancelled') return 'cancelled'
  const active = order.items.filter((i) => i.kitchenStatus !== 'voided' && i.round > 0)
  if (order.fulfilment === 'delivery') {
    if (order.delivery?.status === 'delivered') return 'delivered'
    if (order.delivery?.status === 'out') return 'outForDelivery'
  }
  if (order.fulfilment === 'pickup' && order.pickedUpAt) return 'pickedUp'
  if (active.length === 0) return 'received'

  if (order.fulfilment === 'dineIn') {
    // A table bill grows round by round: follow the latest round
    const latest = Math.max(...active.map((i) => i.round))
    const round = active.filter((i) => i.round === latest)
    if (round.every((i) => i.kitchenStatus === 'served')) return 'served'
    return round.some((i) => RANK[i.kitchenStatus] >= 1) ? 'preparing' : 'received'
  }
  if (active.every((i) => RANK[i.kitchenStatus] >= 2)) return 'ready'
  return active.some((i) => RANK[i.kitchenStatus] >= 1) ? 'preparing' : 'received'
}

function history(order: Order, status: OrderStatus): { status: OrderStatus; at: string }[] {
  const active = order.items.filter((i) => i.kitchenStatus !== 'voided' && i.round > 0)
  const scope =
    order.fulfilment === 'dineIn' && active.length
      ? active.filter((i) => i.round === Math.max(...active.map((x) => x.round)))
      : active
  const min = (xs: (string | null)[]) => xs.filter(Boolean).sort()[0] ?? null
  const max = (xs: (string | null)[]) => xs.filter(Boolean).sort().at(-1) ?? null
  const steps: { status: OrderStatus; at: string | null }[] = [
    { status: 'received', at: order.createdAt },
    { status: 'preparing', at: min(scope.map((i) => i.startedAt ?? i.readyAt)) },
  ]
  if (order.fulfilment !== 'dineIn')
    steps.push({ status: 'ready', at: max(scope.map((i) => i.readyAt)) })
  if (order.fulfilment === 'dineIn')
    steps.push({ status: 'served', at: max(scope.map((i) => i.servedAt)) })
  if (order.fulfilment === 'pickup') steps.push({ status: 'pickedUp', at: order.pickedUpAt })
  if (order.fulfilment === 'delivery') {
    steps.push({ status: 'outForDelivery', at: order.delivery?.outAt ?? null })
    steps.push({ status: 'delivered', at: order.delivery?.deliveredAt ?? null })
  }
  if (status === 'cancelled')
    return [
      { status: 'received', at: order.createdAt },
      { status, at: order.cancelledAt ?? order.updatedAt },
    ]
  const reachedIndex = steps.findIndex((s) => s.status === status)
  return steps
    .slice(0, reachedIndex + 1)
    .map((s, i, arr) => ({ status: s.status, at: s.at ?? arr[i - 1]?.at ?? order.createdAt }))
    .filter((s): s is { status: OrderStatus; at: string } => Boolean(s.at))
}

export function toCustomerOrder(
  order: Order,
  extra: {
    branch: PublicBranch
    tableToken: string | null
    image: (itemId: string) => OrderItemImage
  },
): CustomerOrder {
  const status = customerStatus(order)
  const address: Address | null = order.address
    ? {
        id: `adr_${order.id}`,
        label: (order.address.label as Address['label']) || 'other',
        zoneId: order.address.zoneId,
        building: order.address.building,
        apartment: order.address.apartment,
        street: order.address.street,
        landmark: order.address.landmark,
        lat: order.address.lat,
        lng: order.address.lng,
        isDefault: false,
      }
    : null
  const items = order.items.filter((i) => i.kitchenStatus !== 'voided')
  const t = order.totals
  return {
    id: order.id,
    number: order.number,
    createdAt: order.createdAt,
    orderType: order.fulfilment,
    status,
    statusHistory: history(order, status),
    branch: extra.branch,
    table:
      order.tableNumber != null && extra.tableToken
        ? { number: order.tableNumber, token: extra.tableToken }
        : null,
    scheduledFor: order.scheduledFor,
    address,
    contact: { name: order.customer?.name ?? '', phone: order.customer?.phone ?? '' },
    paymentMethod: order.customerPayment ?? order.payments[0]?.method ?? 'cash',
    paymentStatus: order.status === 'paid' ? 'paid' : 'pending',
    lines: items.map((i) => ({
      id: i.id,
      itemId: i.itemId,
      nameEn: i.nameEn,
      nameAr: i.nameAr,
      image: extra.image(i.itemId),
      sizeId: i.sizeId,
      sizeNameEn: i.sizeNameEn,
      sizeNameAr: i.sizeNameAr,
      modifiers: i.modifiers,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      total: Math.round(i.unitPrice * 100 * i.quantity) / 100,
      note: i.note,
    })),
    totals: {
      itemCount: t.itemCount,
      subtotal: t.subtotal,
      discount: t.discount,
      promoStatus: order.promoCode ? 'applied' : 'none',
      promoShortfall: 0,
      serviceCharge: t.serviceCharge,
      serviceChargeRate: t.serviceChargeRate,
      deliveryFee: t.deliveryFee,
      deliveryFeeWaived: order.fulfilment === 'delivery' && t.deliveryFee === 0,
      vat: t.vat,
      vatRate: t.vatRate,
      vatIncluded: t.vatIncluded,
      total: t.total,
    },
    promoCode: order.promoCode,
    kitchenNote: order.notes,
    estimatedAt: order.estimatedAt ?? order.createdAt,
    rating: order.rating,
    customerId: order.customer?.id ?? null,
    pointsEarned: order.pointsEarned,
  }
}

type OrderItemImage = CustomerOrder['lines'][number]['image']
