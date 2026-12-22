import type { Address } from '@/features/customer-account/schemas/customer.schema'
import type { CartTotals } from '@/features/cart/lib/pricing'
import type {
  MenuImage,
  OrderType,
  PublicBranch,
} from '@/features/customer-menu/schemas/menu.schema'

export const PAYMENT_METHODS = ['cash', 'card', 'online'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const ORDER_STATUSES = [
  'received',
  'preparing',
  'ready',
  'outForDelivery',
  'delivered',
  'pickedUp',
  'served',
  'cancelled',
] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** The steps shown in the tracker, per order type. The last step is terminal. */
export const STATUS_FLOW: Record<OrderType, OrderStatus[]> = {
  delivery: ['received', 'preparing', 'ready', 'outForDelivery', 'delivered'],
  pickup: ['received', 'preparing', 'ready', 'pickedUp'],
  dineIn: ['received', 'preparing', 'served'],
}

export const isTerminalStatus = (status: OrderStatus) =>
  status === 'delivered' || status === 'pickedUp' || status === 'served' || status === 'cancelled'

export interface OrderLineModifier {
  groupId: string
  optionId: string
  nameEn: string
  nameAr: string
  price: number
}

export interface OrderLine {
  id: string
  itemId: string
  nameEn: string
  nameAr: string
  image: MenuImage | null
  sizeId: string | null
  sizeNameEn: string | null
  sizeNameAr: string | null
  modifiers: OrderLineModifier[]
  quantity: number
  unitPrice: number
  total: number
  note: string
}

export interface OrderRating {
  food: number
  service: number
  comment: string
  createdAt: string
}

export interface CustomerOrder {
  id: string
  number: string
  createdAt: string
  orderType: OrderType
  status: OrderStatus
  statusHistory: { status: OrderStatus; at: string }[]
  branch: PublicBranch
  table: { number: number; token: string } | null
  /** Null = as soon as possible */
  scheduledFor: string | null
  address: Address | null
  contact: { name: string; phone: string }
  paymentMethod: PaymentMethod
  paymentStatus: 'pending' | 'paid'
  lines: OrderLine[]
  totals: CartTotals
  promoCode: string | null
  kitchenNote: string
  estimatedAt: string
  rating: OrderRating | null
  customerId: string | null
  pointsEarned: number
}

/* ─── Place order request (the server re-prices everything) ─────────────── */

export interface PlaceOrderLine {
  itemId: string
  sizeId: string | null
  /** groupId → chosen option ids */
  modifiers: Record<string, string[]>
  quantity: number
  note: string
}

export interface PlaceOrderRequest {
  orderType: OrderType
  branchId: string
  tableToken: string | null
  scheduledFor: string | null
  address: Omit<Address, 'id' | 'isDefault'> | null
  contact: { name: string; phone: string }
  paymentMethod: PaymentMethod
  /** Only the last 4 digits ever leave the browser — the card UI is a mock */
  cardLast4: string | null
  lines: PlaceOrderLine[]
  promoCode: string | null
  kitchenNote: string
}

export interface RatingPayload {
  food: number
  service: number
  comment: string
}
