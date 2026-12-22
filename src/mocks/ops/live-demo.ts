/**
 * Demo action (mock API only): "Start a live service now". Adds the live service the seed builds
 * during opening hours, timestamped from now, whatever the opening hours say. It lets someone show
 * the POS, KDS and floor plan in the evening, when the restaurant would really be closed.
 */
import { isOrderClosed, type Order } from '@/features/orders/schemas/order.schema'
import type { LiveServiceResult, LiveServiceStatus } from '@/features/orders/schemas/ops.schema'
import type { Shift } from '@/features/shifts/schemas/shift.schema'
import { isOpenAt } from '@/lib/opening-hours'
import { db, persist, type UserRecord } from '../db'
import { openQrRound } from '../seed/storefront'
import { fail } from '../utils'
import { actorOf, emit, MIN, nextOrderNumber, pricingSettings } from './core'
import { createLiveService } from './live-service'

/** The live service always runs at the main branch (Downtown in the demo data). */
function demoBranch() {
  const active = db.branches.filter((b) => b.status === 'active')
  return (
    active.find((b) => b.code === 'DXB-01') ?? active.find((b) => b.isMain) ?? active[0] ?? null
  )
}

/** Orders still in progress: an open bill, food in the kitchen or a delivery on the road. */
const inProgress = (o: Order) =>
  !isOrderClosed(o) ||
  (o.status !== 'cancelled' && !!o.delivery && o.delivery.status !== 'delivered')

export function liveServiceStatus(now = Date.now()): LiveServiceStatus {
  const branch = demoBranch()
  if (!branch) throw fail(404, 'BRANCH_NOT_FOUND', 'There is no active branch.')
  return {
    open: isOpenAt(db.profile.openingHours, new Date(now)),
    branchId: branch.id,
    branchNameEn: branch.nameEn,
    branchNameAr: branch.nameAr,
    activeOrders: db.orders.filter((o) => o.branchId === branch.id && inProgress(o)).length,
  }
}

/** The branch's open shift, or a new one for one of its cashiers (opened before the first order). */
function openShift(branchId: string, now: number): Shift {
  const existing = db.ops.shifts.find((s) => s.branchId === branchId && s.status === 'open')
  if (existing) return existing
  const busy = new Set(db.ops.shifts.filter((s) => s.status === 'open').map((s) => s.cashier.id))
  const cashier: UserRecord | undefined =
    db.users.find(
      (u) =>
        u.status === 'active' &&
        ['role_cashier', 'role_supervisor'].includes(u.roleId) &&
        u.branchIds.includes(branchId) &&
        u.id !== 'usr_cashier' &&
        !busy.has(u.id),
    ) ?? db.users.find((u) => u.id === 'usr_manager')
  if (!cashier) throw fail(409, 'LIVE_SERVICE_UNAVAILABLE', 'There is no cashier for this branch.')
  const shift: Shift = {
    id: `shf_demo_${now.toString(36)}`,
    number: `S-${db.ops.nextShiftNumber++}`,
    branchId,
    cashier: actorOf(cashier),
    status: 'open',
    openedAt: new Date(now - 80 * MIN).toISOString(),
    closedAt: null,
    openingCash: 750,
    openingCount: { '500': 1, '100': 2, '50': 1 },
    closingCount: null,
    countedCash: null,
    expectedCash: null,
    difference: null,
    closedBy: null,
    approvedBy: null,
    note: '',
    movements: [],
  }
  db.ops.shifts.unshift(shift)
  return shift
}

export function startLiveService(now = Date.now()): LiveServiceResult {
  const branch = demoBranch()
  if (!branch) throw fail(404, 'BRANCH_NOT_FOUND', 'There is no active branch.')
  if (
    db.orders.some((o) => o.branchId === branch.id && o.id.startsWith('ord_live') && inProgress(o))
  )
    throw fail(409, 'LIVE_SERVICE_RUNNING', 'A live service is already running.')
  const stamp = now.toString(36)
  const tables = db.shop.tables
  // A service already fills the floor: nothing to add (checked before anything changes)
  const merged = new Set(tables.flatMap((t) => t.session?.mergedTableIds ?? []))
  const free = tables.filter(
    (t) =>
      t.branchId === branch.id &&
      !t.session &&
      !t.reservation &&
      !t.needsCleaning &&
      !merged.has(t.id),
  )
  if (free.length < 4)
    throw fail(
      409,
      'LIVE_SERVICE_UNAVAILABLE',
      'The floor is already busy: there is no room for it.',
    )
  const settings = pricingSettings()
  const orders: Order[] = []

  // Table 12 has a guest who ordered through its QR menu (the README's QR link opens it)
  const table12 = tables.find((t) => t.branchId === branch.id && t.number === 12)
  if (table12 && !table12.session && !table12.reservation && !table12.needsCleaning)
    orders.push(
      openQrRound({
        table: table12,
        roundAt: new Date(now - 35 * MIN),
        id: `ord_table12_${stamp}`,
        sessionId: `ses_table12_${stamp}`,
        number: nextOrderNumber(),
        items: db.menu.items,
        settings,
      }),
    )

  const live = createLiveService({
    now,
    idPrefix: `live${stamp}`,
    scale: 1,
    closeAt: Infinity,
    branch,
    users: db.users,
    items: db.menu.items,
    settings,
    tables,
    zones: db.shop.zones,
    drivers: db.ops.drivers,
    shift: openShift(branch.id, now),
    nextNumber: nextOrderNumber,
  })
  orders.push(...live.orders)

  for (const call of live.calls)
    db.ops.calls.push({
      id: `call_${call.tableId}_${call.type}_${stamp}`,
      ...call,
      doneAt: null,
      doneBy: null,
    })
  db.orders.unshift(...orders)
  for (const order of orders) emit('created', { order, data: { demo: true } })
  persist()

  return {
    branchId: branch.id,
    orders: orders.length,
    tables: new Set(orders.map((o) => o.tableId).filter(Boolean)).size,
    tickets: orders.filter((o) => o.items.some((i) => i.sentAt && i.kitchenStatus !== 'served'))
      .length,
    deliveries: orders.filter((o) => o.delivery).length,
  }
}
