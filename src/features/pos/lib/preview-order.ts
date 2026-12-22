/**
 * The order as the cashier sees it: the saved order plus the lines not saved yet, priced with
 * the same utility as the server. Also builds the optimistic copies used while offline.
 */
import { blankOrder, finalizeOrder, makeItem, toOrderRow } from '@/features/orders/lib/build-item'
import type { OpsMenu, OrderListRow } from '@/features/orders/schemas/ops.schema'
import {
  type Actor,
  fulfilmentFor,
  type Order,
  type OrderItem,
  type Payment,
  type PayRequest,
} from '@/features/orders/schemas/order.schema'
import type { DraftLine, PosState } from './pos-state'

export function draftItems(
  lines: DraftLine[],
  menu: OpsMenu,
  fulfilment: Order['fulfilment'],
  actor: Actor | null,
  round = 0,
  sentAt: string | null = null,
): OrderItem[] {
  return lines.flatMap((line) => {
    const menuItem = menu.items.find((m) => m.id === line.itemId)
    return menuItem
      ? [makeItem(menuItem, line, fulfilment, { round, sentAt, actor, id: line.key })]
      : []
  })
}

const clone = <T>(value: T): T => structuredClone(value)

/** Saved order + unsaved lines (or a brand-new draft), with totals. */
export function previewOrder({
  base,
  state,
  menu,
  branchId,
  actor,
}: {
  base: OrderListRow | null | undefined
  state: PosState
  menu: OpsMenu
  branchId: string
  actor: Actor | null
}): OrderListRow {
  const { setup } = state
  const fulfilment =
    base?.fulfilment ?? fulfilmentFor(setup.type, setup.address ? 'delivery' : 'pickup')
  const extra = draftItems(state.lines, menu, fulfilment, actor)
  if (base) {
    if (extra.length === 0) return base
    const order = clone(base) as Order
    order.items = [...order.items, ...extra]
    return toOrderRow(finalizeOrder(order, menu.pricing))
  }
  const zone = setup.address ? menu.zones.find((z) => z.id === setup.address!.zoneId) : undefined
  const order = blankOrder({
    id: 'draft',
    number: '',
    branchId,
    type: setup.type,
    source: setup.source,
    fulfilment,
    createdAt: new Date().toISOString(),
    tableId: setup.tableId,
    tableNumber: setup.tableNumber,
    guests: setup.guests,
    customer: setup.customer,
    address: setup.address,
    aggregatorRef: setup.aggregatorRef || null,
    notes: setup.notes,
    items: extra,
    discount: state.discount,
    deliveryFee: fulfilment === 'delivery' && setup.type !== 'aggregator' ? (zone?.fee ?? 0) : 0,
  })
  return toOrderRow(finalizeOrder(order, menu.pricing))
}

/** Optimistic copy of an order created while offline (numbered OFF-xxxx until it syncs). */
export function offlineOrder({
  id,
  state,
  menu,
  branchId,
  actor,
  send,
  isWaiter,
  shiftId,
}: {
  id: string
  state: PosState
  menu: OpsMenu
  branchId: string
  actor: Actor
  send: boolean
  isWaiter: boolean
  shiftId: string | null
}): OrderListRow {
  const now = new Date().toISOString()
  const draft = previewOrder({ base: null, state, menu, branchId, actor })
  const order = clone(draft) as Order
  order.id = id
  order.number = `OFF-${id.slice(-4).toUpperCase()}`
  order.createdAt = now
  order.updatedAt = now
  order.offline = true
  order.cashier = isWaiter ? null : actor
  order.waiter = state.setup.type === 'dine_in' && isWaiter ? actor : null
  order.shiftId = shiftId
  order.heldAt = send ? null : now
  order.sentAt = send ? now : null
  order.items = order.items.map((item, k) => ({
    ...item,
    id: `${id}_${k}`,
    round: send ? 1 : 0,
    sentAt: send ? now : null,
  }))
  return toOrderRow(finalizeOrder(order, menu.pricing))
}

/** Optimistic copy after adding lines offline. */
export function offlineAddItems(
  base: OrderListRow,
  lines: DraftLine[],
  batchId: string,
  menu: OpsMenu,
  actor: Actor,
  send: boolean,
): OrderListRow {
  const order = clone(base) as Order
  const now = new Date().toISOString()
  const round = send ? Math.max(0, ...order.items.map((i) => i.round)) + 1 : 0
  const items = draftItems(lines, menu, order.fulfilment, actor, round, send ? now : null).map(
    (item, k) => ({ ...item, id: `${batchId}_${k}` }),
  )
  order.items = [...order.items, ...items]
  return toOrderRow(finalizeOrder(order, menu.pricing))
}

/** Optimistic copy after a payment taken offline. */
export function offlinePayment(
  base: OrderListRow,
  request: PayRequest,
  menu: OpsMenu,
  actor: Actor,
  shiftId: string | null,
): OrderListRow {
  const order = clone(base) as Order
  const now = new Date().toISOString()
  const payments: Payment[] = request.tenders.map((t, k) => ({
    id: `${request.clientId}_${k}`,
    method: t.method,
    amount: t.amount,
    tip: t.tip,
    tendered: t.method === 'cash' ? t.tendered : t.amount,
    changeGiven:
      t.method === 'cash' ? Math.max(0, Math.round((t.tendered - t.amount) * 100) / 100) : 0,
    cardLast4: t.cardLast4,
    reference: null,
    splitLabel: t.splitLabel,
    items: t.items,
    createdAt: now,
    by: actor,
    shiftId,
    offline: true,
  }))
  for (const t of request.tenders)
    for (const pick of t.items ?? []) {
      const item = order.items.find((i) => i.id === pick.itemId)
      if (item) item.paidQuantity = Math.min(item.quantity, item.paidQuantity + pick.quantity)
    }
  order.items = order.items.map((i) =>
    i.round === 0 && i.kitchenStatus !== 'voided' ? { ...i, round: 1, sentAt: now } : i,
  )
  order.payments = [...order.payments, ...payments]
  order.cashier ??= actor
  return toOrderRow(finalizeOrder(order, menu.pricing))
}
