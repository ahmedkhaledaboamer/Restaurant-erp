/**
 * Operations seed: drivers, cashier shifts and a realistic stream of orders over the last three
 * services (closed, paid, with voids, discounts and refunds), plus a live service right now:
 * occupied tables, kitchen tickets in progress, deliveries on the road, a held order…
 *
 * Every order sits inside the opening hours (Asia/Dubai). Seeded while the doors are closed,
 * the last service has ended: shifts are closed and nothing is in progress (no open tables,
 * tickets or deliveries) until someone rings up a new order. Seeded within 15 minutes of
 * opening, the live service is skipped too; up to 70 minutes after opening it is compressed to
 * fit the time since the doors opened.
 */
import type { PricingSettings } from '@/features/cart/lib/pricing'
import type { DeliveryZone, MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import {
  type Actor,
  AGGREGATORS,
  type Order,
  type Payment,
  type PosOrderType,
} from '@/features/orders/schemas/order.schema'
import type { Branch } from '@/features/settings/schemas/settings.schema'
import { buildShiftReport } from '@/features/shifts/lib/shift-report'
import type { CashCount, Shift } from '@/features/shifts/schemas/shift.schema'
import { type DayHours, isWithinWindow } from '@/lib/opening-hours'
import type { UserRecord } from '../db'
import { blankOrder, finalizeOrder, type ItemRequest, makeItem } from '../ops/builders'
import { createLiveService } from '../ops/live-service'
import { recentServices } from '../ops/service-hours'
import type { AreaRecord, DriverRecord, OpsDb } from '../ops/types'
import type { TableRecord } from './storefront'

const MIN = 60_000
const HOUR = 60 * MIN

/* ─── Deterministic randomness ──────────────────────────────────────────── */

function prng(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    chance: (p: number) => next() < p,
    pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)]!,
    weighted: <T>(entries: [T, number][]) => {
      const total = entries.reduce((s, [, w]) => s + w, 0)
      let r = next() * total
      for (const [value, w] of entries) {
        r -= w
        if (r <= 0) return value
      }
      return entries[entries.length - 1]![0]
    },
  }
}
type Rng = ReturnType<typeof prng>

/* ─── Reference data ────────────────────────────────────────────────────── */

const DRIVERS: Record<string, [string, string, string][]> = {
  'DXB-01': [
    ['Imran Qureshi', '+971552304411', 'Motorbike · D 48213'],
    ['Joseph Mathew', '+971504417820', 'Motorbike · D 51907'],
    ['Rashid Ali', '+971561128834', 'Car · K 30218'],
    ['Bilal Ahmed', '+971586640127', 'Motorbike · D 77452'],
  ],
  'MAR-02': [
    ['Sajid Mehmood', '+971553372190', 'Motorbike · M 21876'],
    ['Thomas Varghese', '+971506638415', 'Motorbike · M 66310'],
    ['Ahmed Saleh', '+971527719054', 'Car · P 14092'],
  ],
  'JBR-03': [
    ['Kareem Nasser', '+971548820371', 'Motorbike · J 50122'],
    ['Arjun Nair', '+971501193326', 'Motorbike · J 31447'],
  ],
}

const GUESTS = [
  ['Aisha Al Marri', '+971501112233'],
  ['Hamdan Al Falasi', '+971555667788'],
  ['Priya Sharma', '+971527781144'],
  ['James Carter', '+971564402218'],
  ['Noura Al Suwaidi', '+971509987711'],
  ['Mohammed Rahman', '+971586631190'],
  ['Elena Petrova', '+971543317762'],
  ['Khalid Al Shamsi', '+971502245580'],
  ['Fatima Zahra', '+971558812047'],
  ['Daniel Kim', '+971521184463'],
  ['Mariam Haddad', '+971566120734'],
  ['Omar Farouk', '+971508843216'],
] as const

const DISCOUNT_REASONS = ['loyalGuest', 'complaint', 'staffMeal', 'manager'] as const
const VOID_REASONS = ['customerChanged', 'wrongItem', 'kitchenError'] as const

/** Dubai hour (0–23) of a timestamp. */
const dubaiHour = (ms: number) => new Date(ms + 4 * HOUR).getUTCHours()

/** How much trade a stretch of time carries (sum of hourly weights, in 15-minute steps). */
function tradeBetween(from: number, to: number) {
  let total = 0
  for (let t = from; t < to; t += 15 * MIN) total += HOUR_WEIGHT[dubaiHour(t)]! / 4
  return total
}

/** How busy each hour is (lunch and dinner peaks). */
const HOUR_WEIGHT = [
  0.4, 0.2, 0, 0, 0, 0, 0, 0.3, 0.7, 0.8, 0.7, 0.9, 1.6, 2, 1.7, 0.9, 0.7, 0.8, 1.2, 1.9, 2.2, 2,
  1.4, 0.8,
]

/* ─── Helpers ───────────────────────────────────────────────────────────── */

function randomLines(rng: Rng, items: MenuItem[], at: number, count: number): ItemRequest[] {
  const date = new Date(at)
  const pool = items.filter((i) => !i.availability || isWithinWindow(i.availability, date))
  const lines: ItemRequest[] = []
  for (let k = 0; k < count; k++) {
    const item = rng.pick(pool)
    const sizeId = item.sizes.length ? rng.pick(item.sizes).id : null
    const modifiers: Record<string, string[]> = {}
    for (const group of item.modifierGroups) {
      const available = group.options.filter((o) => o.isAvailable)
      const wanted = Math.max(group.min, rng.chance(0.35) ? 1 : 0)
      const n = Math.min(wanted, group.max, available.length)
      const chosen = new Set<string>()
      while (chosen.size < n) chosen.add(rng.pick(available).id)
      if (chosen.size) modifiers[group.id] = [...chosen]
    }
    lines.push({
      itemId: item.id,
      sizeId,
      modifiers,
      quantity: rng.weighted([
        [1, 8],
        [2, 3],
        [3, 1],
      ]),
      note: '',
    })
  }
  return lines
}

function countFor(amount: number): CashCount {
  const count: CashCount = {}
  let rest = Math.round(amount * 100)
  for (const d of [500, 200, 100, 50, 20, 10, 5, 1, 0.5, 0.25]) {
    const fils = Math.round(d * 100)
    const n = Math.floor(rest / fils)
    if (n > 0) {
      count[String(d)] = n
      rest -= n * fils
    }
  }
  return count
}

/* ─── Seed ──────────────────────────────────────────────────────────────── */

export interface OperationsInput {
  now: number
  branches: Branch[]
  users: UserRecord[]
  items: MenuItem[]
  /** Pricing, plus the opening hours that every seeded order must fall within */
  settings: PricingSettings & { openingHours: readonly DayHours[] }
  tables: TableRecord[]
  areas: AreaRecord[]
  zones: DeliveryZone[]
  startNumber: number
}

export function createOperations(input: OperationsInput) {
  const { now, branches, users, items, settings, tables, zones } = input
  const rng = prng(20251221)
  const orders: Order[] = []
  const shifts: Shift[] = []
  const drivers: DriverRecord[] = []
  let shiftNumber = 401

  const active = branches.filter((b) => b.status === 'active')
  const actor = (u: UserRecord): Actor => ({ id: u.id, name: u.name })
  const staffOf = (branchId: string, roleIds: string[]) =>
    users.filter(
      (u) => u.status === 'active' && roleIds.includes(u.roleId) && u.branchIds.includes(branchId),
    )

  for (const branch of active) {
    const code = branch.code.toLowerCase().replace(/-/g, '')
    ;(DRIVERS[branch.code] ?? []).forEach(([name, phone, vehicle], i) =>
      drivers.push({
        id: `drv_${code}_${i + 1}`,
        branchId: branch.id,
        name,
        phone,
        vehicle,
        offline: i === 3,
      }),
    )
  }

  /* Each branch runs two shifts per service (opening to closing), for the last three services. */
  const services = recentServices(settings.openingHours, now, 3)
  const current = services.at(-1)
  const openNow = !!current && current.close > now
  const openFor = openNow ? (now - current.open) / MIN : 0
  /** The live service's clock: 1 = as written, less = squeezed into a service that just opened */
  const liveScale = openFor >= 15 ? Math.min(1, (openFor - 3) / 70) : 0

  for (const branch of active) {
    const code = branch.code.toLowerCase().replace(/-/g, '')
    const isMain = branch.code === 'DXB-01'
    const cashiers = staffOf(branch.id, ['role_cashier', 'role_supervisor']).filter(
      (u) => u.id !== 'usr_cashier',
    )
    const demoCashier = users.find((u) => u.id === 'usr_cashier')!
    const waiters = staffOf(branch.id, ['role_waiter'])
    const branchTables = tables.filter((t) => t.branchId === branch.id)
    const branchZones = zones.filter((z) => z.branchId === branch.id)
    const branchDrivers = drivers.filter((d) => d.branchId === branch.id && !d.offline)
    const manager = users.find((u) => u.id === 'usr_manager')!

    services.forEach((service, wi) => {
      const live = openNow && wi === services.length - 1
      const mid = service.open + (service.close - service.open) / 2
      /** The second shift only exists once the first one has handed over */
      const handedOver = !live || now >= mid + 30 * MIN
      const cashierA =
        isMain && wi === 1
          ? demoCashier
          : (cashiers[wi % Math.max(1, cashiers.length)] ?? demoCashier)
      const cashierB = cashiers[(wi + 1) % Math.max(1, cashiers.length)] ?? cashierA
      const makeShift = (cashier: UserRecord, openedAt: number, closedAt: number | null): Shift => {
        const opening = rng.pick([500, 750, 1000])
        return {
          id: `shf_${code}_${wi}_${shifts.length}`,
          number: `S-${shiftNumber++}`,
          branchId: branch.id,
          cashier: actor(cashier),
          status: closedAt ? 'closed' : 'open',
          openedAt: new Date(openedAt).toISOString(),
          closedAt: closedAt ? new Date(closedAt).toISOString() : null,
          openingCash: opening,
          openingCount: countFor(opening),
          closingCount: null,
          countedCash: null,
          expectedCash: null,
          difference: null,
          closedBy: closedAt ? actor(cashier) : null,
          approvedBy: null,
          note: '',
          movements: [],
        }
      }
      const s1 = makeShift(cashierA, service.open - 10 * MIN, handedOver ? mid : null)
      const s2 = handedOver
        ? makeShift(cashierB, mid + 5 * MIN, live ? null : service.close + 15 * MIN)
        : null
      const end = live ? now : service.close
      if (rng.chance(0.6) && service.open + 2 * HOUR < end)
        s1.movements.push({
          id: `cm_${s1.id}_1`,
          type: 'out',
          amount: rng.pick([45, 60, 85, 120]),
          reason: rng.pick(['supplier', 'petty']),
          at: new Date(service.open + 2 * HOUR).toISOString(),
          by: s1.cashier,
          approvedBy: null,
        })
      if (s2 && mid + 40 * MIN < end)
        s2.movements.push({
          id: `cm_${s2.id}_1`,
          type: 'in',
          amount: 100,
          reason: 'change',
          at: new Date(mid + 40 * MIN).toISOString(),
          by: s2.cashier,
          approvedBy: null,
        })
      shifts.push(s1, ...(s2 ? [s2] : []))
      const shiftAt = (ms: number) => (s2 && ms >= mid ? s2 : s1)

      // Orders come in from opening to last orders (30 minutes before closing). In the running
      // service they stop where the live orders below take over.
      const from = service.open + 5 * MIN
      const lastOrders = service.close - 30 * MIN
      const to = live ? Math.min(lastOrders, now - Math.max(40 * liveScale, 5) * MIN) : lastOrders
      // Nothing (payment, delivery, refund) happens after closing, or after now
      const until = live ? now - 2 * MIN : service.close - MIN
      const count =
        to > from
          ? Math.round(
              ((isMain ? 72 : 26) * tradeBetween(from, to)) / tradeBetween(from, lastOrders),
            )
          : 0
      for (let k = 0; k < count; k++) {
        // Busy hours get more orders
        let at = from + rng.next() * (to - from)
        for (let tries = 0; tries < 6; tries++) {
          if (rng.next() * 2.2 < HOUR_WEIGHT[dubaiHour(at)]!) break
          at = from + rng.next() * (to - from)
        }
        orders.push(
          closedOrder(rng, {
            at,
            until,
            branch,
            items,
            settings,
            shift: shiftAt(at),
            waiters,
            tables: branchTables,
            zones: branchZones,
            drivers: branchDrivers,
            manager,
          }),
        )
      }

      // Close the shifts with a counted cash slightly off (one needed a manager)
      for (const shift of [s1, s2]) {
        if (shift?.status !== 'closed') continue
        const report = buildShiftReport(shift, orders, 'Z')
        const diff =
          shift === s1 && wi === 0 && isMain ? -34.5 : rng.pick([0, 0, -2, 1.5, -5, 0.25])
        shift.expectedCash = report.cash.expected
        shift.countedCash = Math.round((report.cash.expected + diff) * 100) / 100
        shift.difference = diff
        shift.closingCount = countFor(shift.countedCash)
        if (Math.abs(diff) > 20) {
          shift.approvedBy = actor(manager)
          shift.note = 'Short — counted twice, manager approved.'
        }
      }
    })
  }

  orders.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  let number = input.startNumber
  for (const o of orders) o.number = String(number++)

  const liveOrders = !liveScale
    ? []
    : createLiveService({
        now,
        idPrefix: 'live',
        scale: liveScale,
        closeAt: current!.close,
        branch: active.find((b) => b.code === 'DXB-01')!,
        users,
        items,
        settings,
        tables,
        zones,
        drivers,
        shift: shifts.find((s) => s.branchId === 'br_dxb01' && s.status === 'open') ?? null,
        nextNumber: () => String(number++),
      }).orders
  orders.push(...liveOrders)

  // Guests who pressed "Call waiter" / "Request bill" on their table's QR menu
  const calls = tables.flatMap((t) =>
    (Object.entries(t.lastRequests) as ['waiter' | 'bill', string][]).map(([type, at]) => ({
      id: `call_${t.id}_${type}`,
      tableId: t.id,
      branchId: t.branchId,
      type,
      at,
      doneAt: null,
      doneBy: null,
    })),
  )

  const ops: OpsDb = {
    areas: input.areas,
    drivers,
    shifts: shifts.sort((a, b) => b.openedAt.localeCompare(a.openedAt)),
    events: [],
    eventSeq: 0,
    bumps: [],
    calls,
    approvals: [],
    settings: {
      discountLimitPercent: 15,
      discountLimitAmount: 50,
      shiftDifferenceThreshold: 20,
      cashOutLimit: 200,
    },
    nextShiftNumber: shiftNumber,
  }
  return { ops, orders, nextNumber: number }
}

/* ─── A finished order somewhere in the past ────────────────────────────── */

interface ClosedOrderContext {
  at: number
  /** Nothing about the order happens after this (closing time, or now) */
  until: number
  branch: Branch
  items: MenuItem[]
  settings: PricingSettings
  shift: Shift
  waiters: UserRecord[]
  tables: TableRecord[]
  zones: DeliveryZone[]
  drivers: DriverRecord[]
  manager: UserRecord
}

function closedOrder(rng: Rng, ctx: ClosedOrderContext): Order {
  const type = rng.weighted<PosOrderType>([
    ['dine_in', 45],
    ['takeaway', 14],
    ['delivery', 8],
    ['online', 17],
    ['aggregator', 16],
  ])
  const fulfilment =
    type === 'dine_in'
      ? 'dineIn'
      : type === 'takeaway'
        ? 'pickup'
        : type === 'online'
          ? rng.chance(0.65)
            ? 'delivery'
            : 'pickup'
          : 'delivery'
  const source =
    type === 'dine_in'
      ? rng.chance(0.25)
        ? 'qr'
        : rng.chance(0.5)
          ? 'waiter'
          : 'pos'
      : type === 'takeaway'
        ? 'pos'
        : type === 'delivery'
          ? 'phone'
          : type === 'online'
            ? 'web'
            : rng.pick(AGGREGATORS)
  const createdAt = new Date(ctx.at).toISOString()
  const cashier = ctx.shift.cashier
  const waiterUser = type === 'dine_in' && ctx.waiters.length ? rng.pick(ctx.waiters) : null
  const table = type === 'dine_in' ? rng.pick(ctx.tables) : null
  const guest = rng.pick(GUESTS)
  const zone = fulfilment === 'delivery' && ctx.zones.length ? rng.pick(ctx.zones) : null

  const order = blankOrder({
    id: `ord_${Math.floor(ctx.at).toString(36)}${rng.int(100, 999)}`,
    number: '',
    branchId: ctx.branch.id,
    type,
    source,
    fulfilment,
    createdAt,
    aggregatorRef:
      type === 'aggregator'
        ? `${String(source).slice(0, 2).toUpperCase()}-${rng.int(10000, 99999)}`
        : null,
    tableId: table?.id ?? null,
    tableNumber: table?.number ?? null,
    guests: type === 'dine_in' ? rng.int(1, Math.max(2, table?.seats ?? 4)) : 1,
    customer:
      type === 'dine_in' && !rng.chance(0.2) ? null : { id: null, name: guest[0], phone: guest[1] },
    address:
      zone && fulfilment === 'delivery'
        ? {
            zoneId: zone.id,
            building: `${rng.pick(['Burj Views', 'Marina Heights', 'Lake Tower', 'Park Lane', 'Al Fattan'])} ${rng.int(1, 4)}`,
            apartment: String(rng.int(101, 3208)),
            street: zone.nameEn,
            landmark: '',
            lat: null,
            lng: null,
            label: 'home',
          }
        : null,
    waiter: waiterUser ? { id: waiterUser.id, name: waiterUser.name } : null,
    cashier: source === 'web' || source === 'qr' ? null : cashier,
    shiftId: source === 'web' || source === 'qr' ? null : ctx.shift.id,
    deliveryFee: zone && type !== 'aggregator' ? zone.fee : 0,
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
    customerPayment: type === 'online' ? rng.pick(['online', 'online', 'cash', 'card']) : null,
  })

  const reqs = randomLines(rng, ctx.items, ctx.at, rng.int(1, type === 'dine_in' ? 5 : 3))
  order.items = reqs.flatMap((r) => {
    const menuItem = ctx.items.find((m) => m.id === r.itemId)
    return menuItem
      ? [makeItem(menuItem, r, fulfilment, { round: 1, sentAt: createdAt, actor: cashier })]
      : []
  })
  order.sentAt = createdAt

  const t = (minutes: number) =>
    new Date(Math.min(ctx.at + minutes * MIN, Math.max(ctx.at, ctx.until))).toISOString()
  for (const item of order.items) {
    item.startedAt = t(rng.int(1, 3))
    item.readyAt = t(item.prepMinutes + rng.int(-2, 6))
    item.servedAt = t(item.prepMinutes + rng.int(5, 10))
    item.kitchenStatus = 'served'
  }

  // Voids, discounts
  if (rng.chance(0.05) && order.items.length > 1) {
    const item = order.items[0]!
    item.kitchenStatus = 'voided'
    item.voidReason = rng.pick(VOID_REASONS)
    item.voidedBy = { id: ctx.manager.id, name: ctx.manager.name }
    item.voidedAt = t(4)
  }
  if (rng.chance(0.08))
    order.discount = {
      type: 'percent',
      value: rng.pick([10, 15]),
      reason: rng.pick(DISCOUNT_REASONS),
      approvedBy: null,
    }
  finalizeOrder(order, ctx.settings)

  if (rng.chance(0.02)) {
    order.status = 'cancelled'
    order.cancelReason = 'customerLeft'
    order.cancelledAt = t(6)
    order.updatedAt = order.cancelledAt
    return order
  }

  if (fulfilment === 'pickup') order.pickedUpAt = t(order.items[0]!.prepMinutes + 8)
  if (order.delivery) {
    const driver = ctx.drivers.length ? rng.pick(ctx.drivers) : null
    order.delivery = {
      status: 'delivered',
      driverId: type === 'aggregator' ? null : (driver?.id ?? null),
      driverName: type === 'aggregator' ? null : (driver?.name ?? null),
      assignedAt: t(12),
      outAt: t(18),
      deliveredAt: t(rng.int(32, 48)),
    }
  }

  // Payment
  const due = order.totals.due
  const payAt =
    type === 'dine_in'
      ? t(rng.int(35, 80))
      : type === 'takeaway'
        ? t(1)
        : order.delivery?.deliveredAt && type === 'delivery'
          ? order.delivery.deliveredAt
          : createdAt
  const by = order.cashier ?? { id: 'customer', name: 'Customer' }
  const payment = (
    method: Payment['method'],
    amount: number,
    extra: Partial<Payment> = {},
  ): Payment => ({
    id: `pay_${order.id}_${order.payments.length + 1}`,
    method,
    amount,
    tip: 0,
    tendered: amount,
    changeGiven: 0,
    cardLast4: method === 'card' ? String(rng.int(1000, 9999)) : null,
    reference: method === 'online' ? `PG-${rng.int(100000, 999999)}` : null,
    splitLabel: null,
    items: null,
    createdAt: payAt,
    by,
    shiftId: type === 'aggregator' || source === 'web' || source === 'qr' ? null : order.shiftId,
    offline: false,
    ...extra,
  })
  if (type === 'aggregator' || (type === 'online' && order.customerPayment === 'online')) {
    order.payments.push(payment('online', due))
  } else if (source === 'web' || source === 'qr') {
    order.payments.push(payment(order.customerPayment === 'card' ? 'card' : 'cash', due))
  } else if (type === 'dine_in' && rng.chance(0.08)) {
    const half = Math.round((due / 2) * 100) / 100
    order.payments.push(payment('cash', half, { splitLabel: '1/2' }))
    order.payments.push(
      payment('card', Math.round((due - half) * 100) / 100, { splitLabel: '2/2' }),
    )
  } else if (rng.chance(0.4)) {
    const tendered = Math.ceil(due / 50) * 50
    order.payments.push(
      payment('cash', due, { tendered, changeGiven: Math.round((tendered - due) * 100) / 100 }),
    )
  } else {
    order.payments.push(
      payment('card', due, {
        tip: type === 'dine_in' && rng.chance(0.3) ? rng.pick([5, 10, 15]) : 0,
      }),
    )
  }
  finalizeOrder(order, ctx.settings)
  order.paidAt = payAt
  order.updatedAt = payAt

  if (rng.chance(0.015) && order.cashier) {
    const item = order.items.find((i) => i.kitchenStatus !== 'voided')!
    order.refunds.push({
      id: `rfd_${order.id}`,
      amount: Math.min(due, item.unitPrice),
      method: order.payments[0]!.method,
      items: [{ itemId: item.id, quantity: 1, amount: Math.min(due, item.unitPrice) }],
      reason: 'quality',
      approvedBy: { id: ctx.manager.id, name: ctx.manager.name },
      by: order.cashier,
      createdAt: t(90),
      shiftId: order.shiftId,
    })
    finalizeOrder(order, ctx.settings)
    order.paidAt = payAt
  }
  return order
}
