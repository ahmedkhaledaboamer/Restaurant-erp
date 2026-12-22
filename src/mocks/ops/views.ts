/** Read models built from the mock database: floor, KDS board, waiter inbox, order rows. */
import type {
  KdsStation,
  KdsTicket,
  KdsTicketItem,
  KdsView,
  StationProgress,
} from '@/features/kds/schemas/kds.schema'
import type { Driver, WaiterNotification } from '@/features/orders/schemas/ops.schema'
import { isOrderClosed, type OrderItem, type Station } from '@/features/orders/schemas/order.schema'
import type { FloorView, TableStatus, TableView } from '@/features/tables/schemas/table.schema'
import { db } from '../db'
import { floorReservation } from '../people/reservations'
import type { TableRecord } from '../seed/storefront'
import { MIN, tableOrders } from './core'

/* ─── Floor ─────────────────────────────────────────────────────────────── */

export function tableView(table: TableRecord, now = Date.now()): TableView {
  const orders = tableOrders(table).filter((o) => o.status !== 'cancelled')
  const open = orders.filter(
    (o) =>
      !isOrderClosed(o) ||
      o.items.some((i) => i.kitchenStatus !== 'served' && i.kitchenStatus !== 'voided'),
  )
  const call =
    db.ops.calls
      .filter((c) => c.tableId === table.id && !c.doneAt)
      .sort((a, b) => b.at.localeCompare(a.at))[0] ?? null
  // Bookings from the reservations module come first; the table's own note is the fallback
  const reservation =
    floorReservation(table.id, now) ??
    (table.reservation && new Date(table.reservation.at).getTime() > now - 30 * MIN
      ? table.reservation
      : null)

  let status: TableStatus = 'available'
  if (table.session && open.length) {
    status = table.session.billRequestedAt ? 'billRequested' : 'occupied'
  } else if (table.needsCleaning) status = 'needsCleaning'
  else if (reservation && new Date(reservation.at).getTime() < now + 2 * 60 * MIN)
    status = 'reserved'

  const main = open[0] ?? null
  const waiter = main?.waiter ?? null
  const due = open.reduce((s, o) => s + Math.round(o.totals.due * 100), 0) / 100
  return {
    id: table.id,
    areaId: table.areaId,
    number: table.number,
    seats: table.seats,
    shape: table.shape,
    x: table.x,
    y: table.y,
    width: table.width,
    height: table.height,
    rotation: table.rotation,
    branchId: table.branchId,
    token: table.token,
    status,
    orderIds: open.map((o) => o.id),
    orderNumber: main?.number ?? null,
    guests: open.reduce((n, o) => n + o.guests, 0),
    waiter,
    openedAt: table.session && open.length ? table.session.openedAt : null,
    billAmount: due,
    itemsReady: open.reduce(
      (n, o) => n + o.items.filter((i) => i.kitchenStatus === 'ready').length,
      0,
    ),
    call: call ? { id: call.id, type: call.type, at: call.at } : null,
    reservation,
    mergedTableNumbers: (table.session?.mergedTableIds ?? [])
      .map((id) => db.shop.tables.find((t) => t.id === id)?.number)
      .filter((n): n is number => n != null),
  }
}

export function floorView(branchId: string): FloorView {
  return {
    areas: db.ops.areas
      .filter((a) => a.branchId === branchId)
      .map(({ id, nameEn, nameAr }) => ({ id, nameEn, nameAr })),
    tables: db.shop.tables
      .filter((t) => t.branchId === branchId)
      .sort((a, b) => a.number - b.number)
      .map((t) => tableView(t)),
  }
}

/* ─── KDS ───────────────────────────────────────────────────────────────── */

const toTicketItem = (i: OrderItem): KdsTicketItem => ({
  id: i.id,
  nameEn: i.nameEn,
  nameAr: i.nameAr,
  sizeNameEn: i.sizeNameEn,
  sizeNameAr: i.sizeNameAr,
  modifiers: i.modifiers.map((m) => ({ nameEn: m.nameEn, nameAr: m.nameAr })),
  quantity: i.quantity,
  note: i.note,
  allergy: i.allergy,
  station: i.station,
  status: i.kitchenStatus,
  prepMinutes: i.prepMinutes,
  seat: i.seat,
  course: i.course,
  voidedAt: i.voidedAt,
  voidReason: i.voidReason,
})

export const ticketId = (orderId: string, round: number) => `${orderId}~${round}`

export function parseTicketId(id: string) {
  const [orderId, round] = id.split('~')
  return { orderId: orderId ?? '', round: Number(round) }
}

function progress(items: OrderItem[]): StationProgress {
  const live = items.filter((i) => i.kitchenStatus !== 'voided')
  if (live.length === 0) return 'served'
  if (live.every((i) => i.kitchenStatus === 'served')) return 'served'
  if (live.every((i) => i.kitchenStatus === 'ready' || i.kitchenStatus === 'served')) return 'ready'
  if (live.some((i) => i.kitchenStatus !== 'new')) return 'preparing'
  return 'pending'
}

const bumpFor = (id: string, station: KdsStation) =>
  db.ops.bumps
    .filter((b) => b.ticketId === id && (b.station === station || b.station === 'all'))
    .sort((a, b) => b.at.localeCompare(a.at))[0] ?? null

/** Kitchen order tickets of a branch for a station and view (kitchen, expo or recall). */
export function kdsTickets(branchId: string, station: KdsStation, view: KdsView, now = new Date()) {
  const since = now.getTime() - 18 * 60 * MIN
  const tickets: KdsTicket[] = []
  for (const order of db.orders) {
    if (new Date(order.createdAt).getTime() < since) break
    if (order.branchId !== branchId || order.status === 'cancelled') continue
    const rounds = [...new Set(order.items.filter((i) => i.round > 0).map((i) => i.round))]
    for (const round of rounds) {
      const all = order.items.filter(
        (i) => i.round === round && i.sentAt && i.sentAt <= now.toISOString(),
      )
      if (all.length === 0) continue
      const id = ticketId(order.id, round)
      const scoped = station === 'all' ? all : all.filter((i) => i.station === station)
      if (scoped.length === 0) continue
      const live = scoped.filter((i) => i.kitchenStatus !== 'voided')
      const stations: KdsTicket['stations'] = {}
      for (const s of new Set(all.map((i) => i.station)) as Set<Station>)
        stations[s] = progress(all.filter((i) => i.station === s))

      const bump = bumpFor(id, station)
      const stationBumps = (Object.keys(stations) as Station[]).every((s) => bumpFor(id, s))
      const bumped = station === 'all' ? Boolean(bump) || stationBumps : Boolean(bump)
      const pending = live.some((i) => i.kitchenStatus !== 'served')

      let include = false
      if (view === 'kitchen') include = pending && !bumped
      if (view === 'expo')
        include = all.some((i) => i.kitchenStatus !== 'served' && i.kitchenStatus !== 'voided')
      if (view === 'recall') {
        const at = bump?.at ?? null
        include = Boolean(at) && new Date(at!).getTime() > now.getTime() - 30 * MIN
      }
      if (!include) continue

      const served = live.length > 0 && live.every((i) => i.servedAt)
      tickets.push({
        id,
        orderId: order.id,
        orderNumber: order.number,
        round,
        isAddition: round > 1,
        type: order.type,
        fulfilment: order.fulfilment,
        source: order.source,
        tableNumber: order.tableNumber,
        guests: order.guests,
        waiterName: order.waiter?.name ?? null,
        customerName: order.customer?.name || null,
        notes: round === 1 ? order.notes : '',
        sentAt: all[0]!.sentAt!,
        items: (view === 'expo' ? all : scoped).map(toTicketItem),
        stations,
        prepMinutes: Math.max(...live.map((i) => i.prepMinutes), 0),
        bumpedAt: bump?.at ?? null,
        servedAt: served
          ? (live
              .map((i) => i.servedAt!)
              .sort()
              .at(-1) ?? null)
          : null,
      })
    }
  }
  if (view === 'recall')
    return tickets.sort((a, b) => (b.bumpedAt ?? '').localeCompare(a.bumpedAt ?? ''))
  return tickets.sort((a, b) => a.sentAt.localeCompare(b.sentAt))
}

/* ─── Waiter inbox ──────────────────────────────────────────────────────── */

export function waiterInbox(branchId: string, now = Date.now()): WaiterNotification[] {
  const recent = now - 30 * MIN
  const notes: WaiterNotification[] = []
  for (const call of db.ops.calls) {
    if (call.branchId !== branchId) continue
    if (call.doneAt && new Date(call.doneAt).getTime() < recent) continue
    const table = db.shop.tables.find((t) => t.id === call.tableId)
    const order = table ? (tableOrders(table).find((o) => !isOrderClosed(o)) ?? null) : null
    notes.push({
      id: call.id,
      kind: call.type,
      tableId: call.tableId,
      tableNumber: table?.number ?? null,
      orderId: order?.id ?? null,
      orderNumber: order?.number ?? null,
      items: [],
      at: call.at,
      done: Boolean(call.doneAt),
    })
  }
  for (const order of db.orders) {
    if (new Date(order.createdAt).getTime() < now - 12 * 60 * MIN) break
    if (
      order.branchId !== branchId ||
      order.fulfilment !== 'dineIn' ||
      order.status === 'cancelled'
    )
      continue
    const rounds = new Set(
      order.items.filter((i) => i.kitchenStatus === 'ready').map((i) => i.round),
    )
    for (const round of rounds) {
      const ready = order.items.filter((i) => i.round === round && i.kitchenStatus === 'ready')
      notes.push({
        id: `ready~${order.id}~${round}`,
        kind: 'ready',
        tableId: order.tableId,
        tableNumber: order.tableNumber,
        orderId: order.id,
        orderNumber: order.number,
        items: ready.map((i) => ({ nameEn: i.nameEn, nameAr: i.nameAr, quantity: i.quantity })),
        at: ready
          .map((i) => i.readyAt ?? i.sentAt ?? order.createdAt)
          .sort()
          .at(-1)!,
        done: false,
      })
    }
  }
  return notes.sort((a, b) => Number(a.done) - Number(b.done) || b.at.localeCompare(a.at))
}

/* ─── Orders & drivers ──────────────────────────────────────────────────── */

export { toOrderRow as orderRow } from '@/features/orders/lib/build-item'

export function driverList(branchId: string): Driver[] {
  const today = Date.now() - 12 * 60 * MIN
  return db.ops.drivers
    .filter((d) => d.branchId === branchId)
    .map((d) => {
      const active = db.orders.filter(
        (o) =>
          new Date(o.createdAt).getTime() > today &&
          o.delivery?.driverId === d.id &&
          (o.delivery.status === 'assigned' || o.delivery.status === 'out'),
      )
      return {
        id: d.id,
        name: d.name,
        phone: d.phone,
        vehicle: d.vehicle,
        status: d.offline
          ? 'offline'
          : active.some((o) => o.delivery?.status === 'out')
            ? 'onDelivery'
            : 'available',
        activeOrders: active.length,
      }
    })
}
