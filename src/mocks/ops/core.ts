/** Database helpers for the operations handlers (orders, tables, events, approvals). */
import type { PricingSettings } from '@/features/cart/lib/pricing'
import {
  type Actor,
  isOrderClosed,
  type Order,
  type OrderEventType,
} from '@/features/orders/schemas/order.schema'
import { APPROVAL_PERMISSION, type ApprovalAction } from '@/features/orders/schemas/ops.schema'
import type { Permission } from '@/lib/modules'
import { db, persist, type UserRecord } from '../db'
import type { TableRecord } from '../seed/storefront'
import { currentUser, fail, permissionsOf, uid } from '../utils'
import { finalizeOrder } from './builders'

export const MIN = 60_000

export const pricingSettings = (): PricingSettings => ({
  vatPercent: db.profile.vatPercent,
  serviceChargePercent: db.profile.serviceChargePercent,
  pricesIncludeVat: db.profile.pricesIncludeVat,
})

export const actorOf = (u: Pick<UserRecord, 'id' | 'name'>): Actor => ({ id: u.id, name: u.name })

export const nextOrderNumber = () => String(db.shop.nextOrderNumber++)

export function findOrder(id: string): Order {
  const order = db.orders.find((o) => o.id === id)
  if (!order) throw fail(404, 'ORDER_NOT_FOUND', 'Order not found.')
  return order
}

export function assertOpen(order: Order) {
  if (isOrderClosed(order))
    throw fail(409, 'ORDER_CLOSED', 'This order is already paid or cancelled.')
}

/** Recomputes totals and status (and frees the table once every order on it is closed). */
export function recalc(order: Order, now = new Date()) {
  finalizeOrder(order, pricingSettings(), now)
  order.updatedAt = now.toISOString()
  if (isOrderClosed(order) && order.tableId) {
    const table = db.shop.tables.find((t) => t.id === order.tableId)
    if (table) releaseTableIfDone(table, now)
  }
  return order
}

/** A staff member acted on the order: the demo autopilot stops moving it. */
export function touch(order: Order) {
  order.autopilot = false
  order.updatedAt = new Date().toISOString()
}

/* ─── Event stream ──────────────────────────────────────────────────────── */

const MAX_EVENTS = 600

export function emit(
  type: OrderEventType,
  {
    order = null,
    table = null,
    actor = null,
    data = {},
    branchId = null,
    at = new Date(),
  }: {
    order?: Order | null
    table?: TableRecord | null
    actor?: Actor | null
    data?: Record<string, unknown>
    branchId?: string | null
    at?: Date
  },
) {
  const seq = ++db.ops.eventSeq
  db.ops.events.push({
    id: `evt_${seq}`,
    seq,
    type,
    at: at.toISOString(),
    branchId: order?.branchId ?? table?.branchId ?? branchId,
    orderId: order?.id ?? null,
    orderNumber: order?.number ?? null,
    tableNumber: order?.tableNumber ?? table?.number ?? null,
    actor,
    data,
  })
  if (db.ops.events.length > MAX_EVENTS) db.ops.events.splice(0, db.ops.events.length - MAX_EVENTS)
  persist()
}

/* ─── Branch scope ──────────────────────────────────────────────────────── */

/** The branch a request works in: `branchId` param/body, else the user's first branch. */
export function branchFor(user: UserRecord, requested?: string | null) {
  const id = requested || user.branchIds[0]
  const branch = db.branches.find((b) => b.id === id)
  if (!branch || !user.branchIds.includes(branch.id))
    throw fail(403, 'BRANCH_FORBIDDEN', 'You do not work at this branch.')
  return branch
}

/* ─── Tables ────────────────────────────────────────────────────────────── */

export function findTableById(id: string) {
  const table = db.shop.tables.find((t) => t.id === id)
  if (!table) throw fail(404, 'TABLE_NOT_FOUND', 'Table not found.')
  return table
}

export const tableOrders = (table: TableRecord) =>
  (table.session?.orderIds ?? [])
    .map((id) => db.orders.find((o) => o.id === id))
    .filter((o): o is Order => Boolean(o))

/** The open bill on a table (one per table session). */
export const openTableOrder = (table: TableRecord) =>
  tableOrders(table).find((o) => !isOrderClosed(o)) ?? null

export function seatOrder(table: TableRecord, order: Order, now = new Date()) {
  table.session ??= {
    id: uid('ses'),
    openedAt: now.toISOString(),
    orderIds: [],
    billRequestedAt: null,
    mergedTableIds: [],
  }
  if (!table.session.orderIds.includes(order.id)) table.session.orderIds.push(order.id)
  table.needsCleaning = false
  table.reservation = null
  order.tableId = table.id
  order.tableNumber = table.number
}

/** When every order on the table is closed, the table needs cleaning before the next guests. */
export function releaseTableIfDone(table: TableRecord, now = new Date()) {
  if (!table.session) return
  // Guests are still at the table while a bill is open or food is still coming
  const stillServing = (o: Order) =>
    o.status !== 'cancelled' &&
    o.items.some((i) => i.kitchenStatus !== 'served' && i.kitchenStatus !== 'voided')
  if (tableOrders(table).some((o) => !isOrderClosed(o) || stillServing(o))) return
  for (const mergedId of table.session.mergedTableIds) {
    const merged = db.shop.tables.find((t) => t.id === mergedId)
    if (merged) merged.needsCleaning = true
  }
  table.session = null
  table.needsCleaning = true
  table.lastRequests = {}
  for (const call of db.ops.calls)
    if (call.tableId === table.id && !call.doneAt) call.doneAt = now.toISOString()
}

/* ─── Shifts ────────────────────────────────────────────────────────────── */

export const openShiftOf = (userId: string) =>
  db.ops.shifts.find((s) => s.cashier.id === userId && s.status === 'open') ?? null

/* ─── Permissions & manager approvals ───────────────────────────────────── */

export const can = (user: UserRecord, permission: Permission) =>
  permissionsOf(user).includes(permission)

/** Uses a manager approval once (they expire after 2 minutes). */
export function consumeApproval(id: string | null | undefined, action: ApprovalAction): Actor {
  const record = id ? db.ops.approvals.find((a) => a.id === id) : undefined
  if (
    !record ||
    record.used ||
    record.action !== action ||
    record.expiresAt < new Date().toISOString()
  )
    throw fail(403, 'APPROVAL_REQUIRED', 'A manager needs to approve this.', undefined, { action })
  record.used = true
  return record.approver
}

/**
 * Sensitive actions: the caller needs the permission, or a manager approval for it.
 * `alwaysApprove` asks for a manager PIN even when the caller holds the permission.
 */
export function authorize(
  request: Request,
  action: ApprovalAction,
  approvalId: string | null | undefined,
  { alwaysApprove = false } = {},
) {
  const user = currentUser(request)
  const needsApproval = alwaysApprove || !can(user, APPROVAL_PERMISSION[action])
  const approver = needsApproval ? consumeApproval(approvalId, action) : null
  return { user, actor: actorOf(user), approver }
}
