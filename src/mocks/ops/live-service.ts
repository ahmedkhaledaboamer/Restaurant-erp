/**
 * The live service: what a busy Downtown looks like right now. The seed adds it while the
 * restaurant is open; the demo action ("Start a live service now") adds it on demand.
 */
import type { PricingSettings } from '@/features/cart/lib/pricing'
import type { DeliveryZone, MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import type { Order, OrderItem, PosOrderType } from '@/features/orders/schemas/order.schema'
import type { Branch } from '@/features/settings/schemas/settings.schema'
import type { Shift } from '@/features/shifts/schemas/shift.schema'
import type { UserRecord } from '../db'
import type { TableRecord } from '../seed/storefront'
import { blankOrder, finalizeOrder, makeItem } from './builders'
import type { CallRecord, DriverRecord } from './types'

const MIN = 60_000
const HOUR = 60 * MIN

export interface LiveContext {
  now: number
  /** Makes ids unique when a service is added at runtime ("live" in the seed) */
  idPrefix: string
  /** Squeezes every "minutes ago" when the doors opened less than 70 minutes ago */
  scale: number
  /** When tonight's service closes (Infinity for the demo action, which ignores hours) */
  closeAt: number
  branch: Branch
  users: UserRecord[]
  items: MenuItem[]
  settings: PricingSettings
  tables: TableRecord[]
  zones: DeliveryZone[]
  drivers: DriverRecord[]
  shift: Shift | null
  nextNumber: () => string
}

type LineSpec = [
  itemId: string,
  qty?: number,
  sizeId?: string | null,
  mods?: Record<string, string[]>,
]

interface OrderSpec {
  type: PosOrderType
  source: Order['source']
  minutesAgo: number
  guests?: number
  waiter?: UserRecord | null
  customer?: { name: string; phone: string } | null
  aggregatorRef?: string | null
  zoneId?: string
  notes?: string
}

/** A round sent to the kitchen (minutesAgo < 0: not sent yet) */
interface RoundSpec {
  minutesAgo: number
  lines: LineSpec[]
  status: OrderItem['kitchenStatus'][]
  notes?: (string | null)[]
}

/** What the live service added: its orders, and the guests' calls it rang (for the waiter inbox). */
export interface LiveService {
  orders: Order[]
  calls: Omit<CallRecord, 'id' | 'doneAt' | 'doneBy'>[]
}

/**
 * Adds a live service to the floor: tables with orders at every stage, kitchen tickets, takeaway
 * and delivery orders, a held order. Each table in the story is used when it is free; otherwise
 * the next free table of at least its size, or the order is left out.
 */
export function createLiveService(ctx: LiveContext): LiveService {
  const { now, branch } = ctx
  const waiterUser = ctx.users.find((u) => u.id === 'usr_waiter')!
  const otherWaiter =
    ctx.users.find(
      (u) =>
        u.roleId === 'role_waiter' && u.id !== waiterUser.id && u.branchIds.includes(branch.id),
    ) ?? waiterUser
  const manager = ctx.users.find((u) => u.id === 'usr_manager')!
  const cashier = ctx.shift?.cashier ?? { id: 'usr_cashier', name: 'Cashier' }
  const branchTables = ctx.tables.filter((t) => t.branchId === branch.id)
  const merged = new Set(branchTables.flatMap((t) => t.session?.mergedTableIds ?? []))
  const taken = new Set<string>()
  const isFree = (t: TableRecord) =>
    !t.session && !t.reservation && !t.needsCleaning && !merged.has(t.id) && !taken.has(t.id)
  const byNumber = (n: number) => branchTables.find((t) => t.number === n) ?? null
  /** The table the story wants, else the next free one with as many seats */
  const table = (n: number): TableRecord | null => {
    const wanted = byNumber(n)
    const pick =
      wanted && isFree(wanted)
        ? wanted
        : branchTables.find((t) => isFree(t) && t.seats >= (wanted?.seats ?? 2))
    if (pick) taken.add(pick.id)
    return pick ?? null
  }
  const tableOf = (order: Order) => ctx.tables.find((t) => t.id === order.tableId)!
  const calls: LiveService['calls'] = []
  const request = (t: TableRecord, type: 'waiter' | 'bill', at: string) => {
    t.lastRequests = { ...t.lastRequests, [type]: at }
    calls.push({ tableId: t.id, branchId: t.branchId, type, at })
  }
  const ago = (minutes: number) =>
    new Date(now - (minutes > 0 ? minutes * ctx.scale : minutes) * MIN).toISOString()
  const orders: Order[] = []

  const build = (spec: OrderSpec, rounds: RoundSpec[], t: TableRecord | null = null) => {
    const fulfilment =
      spec.type === 'dine_in' ? 'dineIn' : spec.type === 'takeaway' ? 'pickup' : 'delivery'
    const zone = spec.zoneId ? ctx.zones.find((z) => z.id === spec.zoneId) : undefined
    const order = blankOrder({
      id: `ord_${ctx.idPrefix}_${orders.length + 1}`,
      number: ctx.nextNumber(),
      branchId: branch.id,
      type: spec.type,
      source: spec.source,
      fulfilment,
      createdAt: ago(spec.minutesAgo),
      aggregatorRef: spec.aggregatorRef ?? null,
      tableId: t?.id ?? null,
      tableNumber: t?.number ?? null,
      guests: spec.guests ?? 1,
      customer: spec.customer ? { id: null, ...spec.customer } : null,
      address: zone
        ? {
            zoneId: zone.id,
            building: 'Burj Views B',
            apartment: '1702',
            street: zone.nameEn,
            landmark: '',
            lat: null,
            lng: null,
            label: 'home',
          }
        : null,
      waiter: spec.waiter ? { id: spec.waiter.id, name: spec.waiter.name } : null,
      cashier,
      shiftId: ctx.shift?.id ?? null,
      notes: spec.notes ?? '',
      deliveryFee: zone && spec.type !== 'aggregator' ? zone.fee : 0,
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
    })
    rounds.forEach((round, ri) => {
      round.lines.forEach(([itemId, qty = 1, sizeId = null, mods = {}], li) => {
        const menuItem = ctx.items.find((m) => m.id === itemId)
        if (!menuItem) return
        const sentAt = round.minutesAgo >= 0 ? ago(round.minutesAgo) : null
        const note = round.notes?.[li] ?? ''
        const item = makeItem(
          menuItem,
          { itemId, sizeId, modifiers: mods, quantity: qty, note, allergy: /allerg/i.test(note) },
          fulfilment,
          {
            round: sentAt ? ri + 1 : 0,
            sentAt,
            actor: spec.waiter ? { id: spec.waiter.id, name: spec.waiter.name } : cashier,
          },
        )
        const status = round.status[li] ?? 'new'
        item.kitchenStatus = status
        if (sentAt && status !== 'new') item.startedAt = ago(round.minutesAgo - 1)
        if (status === 'ready' || status === 'served')
          item.readyAt = ago(Math.max(0, round.minutesAgo - item.prepMinutes))
        if (status === 'served')
          item.servedAt = ago(Math.max(0, round.minutesAgo - item.prepMinutes - 3))
        order.items.push(item)
      })
    })
    order.sentAt = order.items.find((i) => i.sentAt)?.sentAt ?? null
    finalizeOrder(order, ctx.settings, new Date(now))
    if (t) {
      t.session = {
        id: `ses_${ctx.idPrefix}_${t.number}`,
        openedAt: order.createdAt,
        orderIds: [order.id],
        billRequestedAt: null,
        mergedTableIds: [],
      }
    }
    orders.push(order)
    return order
  }
  /** A dine-in order on the story's table (or a free one like it); null when the floor is full */
  const seat = (n: number, spec: OrderSpec, rounds: RoundSpec[]) => {
    const t = table(n)
    return t ? build(spec, rounds, t) : null
  }

  /* Dine-in tables */
  const t3 = seat(
    3,
    {
      type: 'dine_in',
      source: 'waiter',
      minutesAgo: 52,
      guests: 2,
      waiter: waiterUser,
    },
    [
      {
        minutesAgo: 50,
        lines: [
          ['shish-tawook', 1, null, { spice: ['medium'] }],
          ['caesar-salad', 1],
          ['iced-lemon-tea', 2, 'regular'],
        ],
        status: ['served', 'served', 'served'],
      },
    ],
  )
  if (t3) {
    tableOf(t3).session!.billRequestedAt = ago(2)
    request(tableOf(t3), 'bill', ago(2))
  }

  seat(
    5,
    {
      type: 'dine_in',
      source: 'waiter',
      minutesAgo: 26,
      guests: 4,
      waiter: waiterUser,
    },
    [
      {
        minutesAgo: 24,
        lines: [
          ['mixed-grill-platter', 1, null, { dips: ['toum', 'hummus'] }],
          ['grilled-salmon', 1],
          ['rainbow-buddha-bowl', 1],
          ['virgin-mojito', 2, 'regular', { flavour: ['classic'] }],
          ['mango-juice', 2],
        ],
        status: ['preparing', 'preparing', 'ready', 'served', 'served'],
        notes: [null, 'Nut allergy — no pesto, no nuts', null, null, null],
      },
    ],
  )

  const t7 = seat(
    7,
    { type: 'dine_in', source: 'pos', minutesAgo: 13, guests: 6, waiter: otherWaiter },
    [
      {
        minutesAgo: 11,
        lines: [
          ['smash-burger', 2, 'double', { bread: ['brioche'] }],
          ['truffle-mushroom-burger', 1],
          ['spicy-wings', 1, '12pc', { sauce: ['buffalo'], spice: ['hot'] }],
          ['loaded-fries', 2],
          ['strawberry-cooler', 3],
        ],
        status: ['preparing', 'new', 'preparing', 'new', 'ready'],
      },
    ],
  )
  if (t7) {
    // A burger was voided after it was sent (manager PIN)
    const voided = t7.items[1]!
    voided.kitchenStatus = 'voided'
    voided.voidReason = 'customerChanged'
    voided.voidedBy = { id: manager.id, name: manager.name }
    voided.voidedAt = ago(6)
    finalizeOrder(t7, ctx.settings, new Date(now))
    request(tableOf(t7), 'waiter', ago(1))
  }

  seat(9, { type: 'dine_in', source: 'waiter', minutesAgo: 5, guests: 2, waiter: waiterUser }, [
    {
      minutesAgo: 3,
      lines: [
        [
          'ribeye-steak',
          1,
          null,
          { doneness: ['medium-rare'], sauce: ['peppercorn'], side: ['fries'] },
        ],
        ['flat-white', 2],
      ],
      status: ['new', 'new'],
    },
  ])

  const t14 = seat(
    14,
    { type: 'dine_in', source: 'pos', minutesAgo: 68, guests: 3, waiter: otherWaiter },
    [
      {
        minutesAgo: 66,
        lines: [
          ['spaghetti-carbonara', 1],
          ['prawn-linguine', 1],
          ['veggie-pizza', 1, 'large', { crust: ['thin'] }],
          ['tiramisu', 2],
        ],
        status: ['served', 'served', 'served', 'served'],
      },
    ],
  )
  if (t14) {
    t14.items[0]!.seat = 1
    t14.items[1]!.seat = 2
    t14.items[2]!.seat = 3
    finalizeOrder(t14, ctx.settings, new Date(now))
    const share = Math.round((t14.totals.total / 3) * 100) / 100
    t14.payments.push({
      id: `pay_${ctx.idPrefix}_t14_1`,
      method: 'card',
      amount: share,
      tip: 5,
      tendered: share,
      changeGiven: 0,
      cardLast4: '7731',
      reference: null,
      splitLabel: '1/3',
      items: null,
      createdAt: ago(4),
      by: cashier,
      shiftId: ctx.shift?.id ?? null,
      offline: false,
    })
    finalizeOrder(t14, ctx.settings, new Date(now))
  }

  seat(
    21,
    {
      type: 'dine_in',
      source: 'waiter',
      minutesAgo: 19,
      guests: 3,
      waiter: waiterUser,
    },
    [
      {
        minutesAgo: 17,
        lines: [
          ['lemon-herb-chicken', 1],
          ['paneer-tikka', 1],
          ['berry-smoothie', 1],
        ],
        status: ['preparing', 'preparing', 'served'],
      },
      {
        minutesAgo: 3,
        lines: [
          ['truffle-fries', 1, 'large'],
          ['iced-latte', 2, 'medium', { milk: ['oat'] }],
        ],
        status: ['new', 'new'],
      },
    ],
  )

  seat(
    27,
    {
      type: 'dine_in',
      source: 'pos',
      minutesAgo: 41,
      guests: 8,
      waiter: otherWaiter,
      notes: 'Birthday — bring the cake with a candle',
    },
    [
      {
        minutesAgo: 38,
        lines: [
          ['chefs-signature-lamb', 1],
          ['smoked-beef-ribs', 2],
          ['mezze-platter', 2, 'for-4'],
          ['signature-mocktail', 4],
        ],
        status: ['ready', 'ready', 'served', 'served'],
      },
      { minutesAgo: 2, lines: [['chocolate-fudge-cake', 1]], status: ['new'] },
    ],
  )

  /* Takeaway and delivery */
  build(
    {
      type: 'takeaway',
      source: 'pos',
      minutesAgo: 9,
      customer: { name: 'Hamdan Al Falasi', phone: '+971555667788' },
    },
    [
      {
        minutesAgo: 9,
        lines: [
          ['double-cheese-burger', 1],
          ['iced-latte', 1, 'large'],
        ],
        status: ['preparing', 'ready'],
      },
    ],
  )
  const ready = build(
    {
      type: 'takeaway',
      source: 'pos',
      minutesAgo: 16,
      customer: { name: 'Priya Sharma', phone: '+971527781144' },
    },
    [
      {
        minutesAgo: 16,
        lines: [
          ['grilled-chicken-bowl', 2],
          ['mango-juice', 2],
        ],
        status: ['ready', 'ready'],
      },
    ],
  )
  build(
    {
      type: 'delivery',
      source: 'phone',
      minutesAgo: 2,
      customer: { name: 'Khalid Al Shamsi', phone: '+971502245580' },
      zoneId: 'business-bay',
    },
    [
      {
        minutesAgo: 2,
        lines: [
          ['mixed-grill-platter', 1, null, { dips: ['toum'] }],
          ['lentil-soup', 2],
        ],
        status: ['new', 'new'],
      },
    ],
  )
  build(
    {
      type: 'aggregator',
      source: 'talabat',
      minutesAgo: 14,
      aggregatorRef: 'TA-48213',
      customer: { name: 'Elena Petrova', phone: '+971543317762' },
      zoneId: 'difc',
    },
    [
      {
        minutesAgo: 14,
        lines: [
          ['beef-bacon-burger', 2],
          ['truffle-fries', 1, 'regular'],
        ],
        status: ['ready', 'ready'],
      },
    ],
  )
  build(
    {
      type: 'aggregator',
      source: 'deliveroo',
      minutesAgo: 7,
      aggregatorRef: 'DR-77104',
      customer: { name: 'Daniel Kim', phone: '+971521184463' },
      zoneId: 'downtown',
    },
    [
      {
        minutesAgo: 7,
        lines: [
          ['penne-arrabbiata', 1],
          ['ny-cheesecake', 1],
        ],
        status: ['preparing', 'new'],
      },
    ],
  )
  const out = build(
    {
      type: 'delivery',
      source: 'phone',
      minutesAgo: 31,
      customer: { name: 'Noura Al Suwaidi', phone: '+971509987711' },
      zoneId: 'downtown',
    },
    [
      {
        minutesAgo: 31,
        lines: [
          ['shawarma-wrap', 3, null, { spice: ['medium'] }],
          ['loaded-fries', 1],
        ],
        status: ['served', 'served'],
      },
    ],
  )
  const driver = ctx.drivers.find((d) => d.branchId === branch.id && !d.offline)!
  out.delivery = {
    status: 'out',
    driverId: driver.id,
    driverName: driver.name,
    assignedAt: ago(14),
    outAt: ago(12),
    deliveredAt: null,
  }

  // A held (parked) takeaway, not sent yet
  const held = build(
    {
      type: 'takeaway',
      source: 'pos',
      minutesAgo: 6,
      customer: { name: 'Mariam Haddad', phone: '+971566120734' },
    },
    [
      {
        minutesAgo: -1,
        lines: [
          ['caesar-salad', 1, null, { protein: ['chicken'] }],
          ['flat-white', 1],
        ],
        status: ['new', 'new'],
      },
    ],
  )
  held.heldAt = ago(5)

  // Cash/card payments for the takeaway orders already handed over at the counter
  for (const o of [ready]) {
    o.payments.push({
      id: `pay_${o.id}`,
      method: 'card',
      amount: o.totals.due,
      tip: 0,
      tendered: o.totals.due,
      changeGiven: 0,
      cardLast4: '0318',
      reference: null,
      splitLabel: null,
      items: null,
      createdAt: o.createdAt,
      by: cashier,
      shiftId: ctx.shift?.id ?? null,
      offline: false,
    })
    finalizeOrder(o, ctx.settings, new Date(o.createdAt))
  }

  /* Floor state that is not an order */
  for (const n of [2, 10, 18]) {
    const t = byNumber(n)
    if (t && isFree(t)) t.needsCleaning = true
  }
  // Upcoming bookings, while there is still an hour of service left after them
  const bookable = (minutesAhead: number) => now + minutesAhead * MIN <= ctx.closeAt - HOUR
  const reserve = (n: number, name: string, minutesAhead: number, guests: number) => {
    const t = byNumber(n)
    if (t && isFree(t) && bookable(minutesAhead))
      t.reservation = { name, at: ago(-minutesAhead), guests }
  }
  reserve(6, 'Al Mansoori', 40, 4)
  reserve(28, 'Delgado', 95, 8)
  return { orders, calls }
}
