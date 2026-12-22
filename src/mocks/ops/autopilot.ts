/**
 * Demo "autopilot" kitchen: storefront orders (QR and web) move along a sped-up timeline so
 * customer tracking works without staff. The moment a staff member touches an order (KDS tap,
 * bump, driver, payment…), `autopilot` turns off and the order follows the staff instead.
 */
import { isOrderClosed, type Order } from '@/features/orders/schemas/order.schema'
import { db } from '../db'
import { emit, recalc } from './core'
import {
  HANDOVER_TIMELINE,
  ITEM_TIMELINE,
  kitchenStartFor,
  onlinePayment,
} from './storefront-orders'

const RANK = { new: 0, preparing: 1, ready: 2, served: 3, voided: -1 } as const
const DAY = 86_400_000

function at(start: Date, seconds: number) {
  return new Date(start.getTime() + seconds * 1000)
}

/** Moves one order forward to where the timeline says it should be. Returns true if changed. */
export function advanceAutopilot(order: Order, now = new Date()): boolean {
  if (!order.autopilot || order.status === 'cancelled') return false
  let changed = false
  const started: string[] = []
  const readied: string[] = []

  for (const item of order.items) {
    if (item.kitchenStatus === 'voided' || !item.sentAt) continue
    const sent = new Date(item.sentAt)
    if (sent > now) continue
    const steps: [keyof typeof RANK, Date][] = [
      ['preparing', at(sent, ITEM_TIMELINE.preparing)],
      ['ready', at(sent, ITEM_TIMELINE.ready)],
    ]
    if (order.fulfilment === 'dineIn') steps.push(['served', at(sent, ITEM_TIMELINE.served)])
    for (const [status, when] of steps) {
      if (when > now || RANK[item.kitchenStatus] >= RANK[status]) continue
      item.kitchenStatus = status as typeof item.kitchenStatus
      if (status === 'preparing') {
        item.startedAt = when.toISOString()
        started.push(item.nameEn)
      }
      if (status === 'ready') {
        item.startedAt ??= when.toISOString()
        item.readyAt = when.toISOString()
        readied.push(item.nameEn)
      }
      if (status === 'served') item.servedAt = when.toISOString()
      changed = true
    }
  }
  if (started.length)
    emit('itemStatus', { order, data: { status: 'preparing', items: started }, at: now })
  if (readied.length)
    emit('itemStatus', { order, data: { status: 'ready', items: readied }, at: now })

  const kitchenStart = kitchenStartFor(order.createdAt, order.scheduledFor)
  const active = order.items.filter((i) => i.kitchenStatus !== 'voided')
  const collect = (when: Date) => {
    if (order.totals.due > 0) {
      const method = order.customerPayment === 'card' ? 'card' : 'cash'
      order.payments.push(onlinePayment(order.totals.due, when.toISOString(), null, method))
    }
  }

  if (order.fulfilment === 'pickup' && !order.pickedUpAt) {
    const when = at(kitchenStart, HANDOVER_TIMELINE.pickedUp)
    if (when <= now) {
      for (const i of active) {
        i.kitchenStatus = 'served'
        i.readyAt ??= when.toISOString()
        i.servedAt = when.toISOString()
      }
      order.pickedUpAt = when.toISOString()
      collect(when)
      emit('pickedUp', { order, at: now })
      changed = true
    }
  }

  if (order.fulfilment === 'delivery' && order.delivery && order.delivery.status !== 'delivered') {
    const outAt = at(kitchenStart, HANDOVER_TIMELINE.outForDelivery)
    const deliveredAt = at(kitchenStart, HANDOVER_TIMELINE.delivered)
    if (outAt <= now && order.delivery.status !== 'out') {
      const driver = db.ops.drivers.find((d) => d.branchId === order.branchId && !d.offline) ?? null
      order.delivery = {
        ...order.delivery,
        status: 'out',
        driverId: order.delivery.driverId ?? driver?.id ?? null,
        driverName: order.delivery.driverName ?? driver?.name ?? null,
        assignedAt: order.delivery.assignedAt ?? outAt.toISOString(),
        outAt: outAt.toISOString(),
      }
      for (const i of active) {
        i.kitchenStatus = 'served'
        i.readyAt ??= outAt.toISOString()
        i.servedAt = outAt.toISOString()
      }
      emit('outForDelivery', { order, data: { driver: order.delivery.driverName }, at: now })
      changed = true
    }
    if (deliveredAt <= now && order.delivery.status === 'out') {
      order.delivery = {
        ...order.delivery,
        status: 'delivered',
        deliveredAt: deliveredAt.toISOString(),
      }
      collect(deliveredAt)
      emit('delivered', { order, at: now })
      changed = true
    }
  }

  if (changed) {
    recalc(order, now)
    // Table bills can still get new QR rounds, so dine-in keeps the autopilot until paid
    if (isFinished(order) && (order.fulfilment !== 'dineIn' || isOrderClosed(order)))
      order.autopilot = false
  }
  return changed
}

/** Every item is served/handed over: nothing left for the autopilot to do. */
function isFinished(order: Order) {
  if (order.fulfilment === 'delivery') return order.delivery?.status === 'delivered'
  if (order.fulfilment === 'pickup') return Boolean(order.pickedUpAt)
  return order.items.every((i) => i.kitchenStatus === 'served' || i.kitchenStatus === 'voided')
}

/** The mock server's clock: advances every recent autopilot order. */
export function tickAutopilot(now = new Date()) {
  const since = now.getTime() - DAY
  for (const order of db.orders) {
    if (new Date(order.createdAt).getTime() < since) break
    if (order.autopilot) advanceAutopilot(order, now)
  }
}
