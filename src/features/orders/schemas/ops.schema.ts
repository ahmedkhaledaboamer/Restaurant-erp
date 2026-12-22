import type { PricingSettings } from '@/features/cart/lib/pricing'
import type {
  DeliveryZone,
  MenuCategory,
  MenuItem,
} from '@/features/customer-menu/schemas/menu.schema'
import type { Permission } from '@/lib/modules'
import type { Order, OrderEvent } from './order.schema'

export interface Driver {
  id: string
  name: string
  phone: string
  vehicle: string
  status: 'available' | 'onDelivery' | 'offline'
  activeOrders: number
}

/** Staff who took or served orders (orders-list filters). */
export interface StaffOptions {
  cashiers: { id: string; name: string }[]
  waiters: { id: string; name: string }[]
}

/** Mock API only: may the demo action "Start a live service now" help here? */
export interface LiveServiceStatus {
  /** Inside opening hours right now */
  open: boolean
  /** The branch the demo service runs at (Downtown) */
  branchId: string
  branchNameEn: string
  branchNameAr: string
  /** Orders still in progress there: open bills, food in the kitchen, deliveries on the road */
  activeOrders: number
}

/** Mock API only: what "Start a live service now" added. */
export interface LiveServiceResult {
  branchId: string
  orders: number
  tables: number
  tickets: number
  deliveries: number
}

/** Actions that need a manager's PIN (or a staff member holding the permission). */
export const APPROVAL_ACTIONS = [
  'voidItem',
  'refund',
  'discount',
  'cancelOrder',
  'closeShift',
  'cashOut',
] as const
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number]

/** The permission an approver must hold for each action. */
export const APPROVAL_PERMISSION: Record<ApprovalAction, Permission> = {
  voidItem: 'pos.voidItem',
  refund: 'pos.refund',
  discount: 'pos.approve',
  cancelOrder: 'orders.void',
  closeShift: 'pos.approve',
  cashOut: 'pos.openDrawer',
}

export interface ApprovalRequest {
  pin: string
  action: ApprovalAction
}

export interface Approval {
  id: string
  action: ApprovalAction
  approver: { id: string; name: string }
  expiresAt: string
}

export type WaiterNotificationKind = 'waiter' | 'bill' | 'ready'

export interface WaiterNotification {
  id: string
  kind: WaiterNotificationKind
  tableId: string | null
  tableNumber: number | null
  orderId: string | null
  orderNumber: string | null
  /** Ready items (kind = ready) */
  items: { nameEn: string; nameAr: string; quantity: number }[]
  at: string
  done: boolean
}

export interface CustomerLookup {
  id: string | null
  name: string
  phone: string
  ordersCount: number
  lastOrderAt: string | null
  addresses: {
    id: string
    label: string
    zoneId: string
    building: string
    apartment: string
    street: string
    landmark: string
    lat: number | null
    lng: number | null
  }[]
}

export interface OpsSettings {
  /** Discounts above this percent (or AED amount) need a manager PIN */
  discountLimitPercent: number
  discountLimitAmount: number
  /** Closing a shift with a bigger cash difference needs a manager PIN */
  shiftDifferenceThreshold: number
  /** Cash-outs above this need a manager PIN even with the permission */
  cashOutLimit: number
}

export interface OrderListRow extends Order {
  itemsCount: number
  paymentMethod: 'cash' | 'card' | 'online' | 'split' | null
  hasVoids: boolean
}

export interface OrderDetails extends OrderListRow {
  events: OrderEvent[]
}

/** Everything the POS, KDS and receipts need about the menu and the business. */
export interface OpsMenu {
  categories: MenuCategory[]
  items: MenuItem[]
  restaurant: {
    nameEn: string
    nameAr: string
    logoUrl: string | null
    phone: string
    address: string
    trn: string
    currency: string
  }
  pricing: PricingSettings
  zones: DeliveryZone[]
  branches: {
    id: string
    code: string
    nameEn: string
    nameAr: string
    address: string
    phone: string
  }[]
}
