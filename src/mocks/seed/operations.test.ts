import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Order } from '@/features/orders/schemas/order.schema'
import { isOpenAt } from '@/lib/opening-hours'
import type { MockDb } from '../db'
import { createSeed } from '.'

/** Every moment something happened to an order (the rating comes later and is not trading). */
function moments(order: Order): string[] {
  return [
    order.createdAt,
    order.sentAt,
    order.paidAt,
    order.cancelledAt,
    order.pickedUpAt,
    order.delivery?.assignedAt,
    order.delivery?.outAt,
    order.delivery?.deliveredAt,
    ...order.items.flatMap((i) => [i.sentAt, i.startedAt, i.readyAt, i.servedAt, i.voidedAt]),
    ...order.payments.map((p) => p.createdAt),
    ...order.refunds.map((r) => r.createdAt),
  ].filter((x): x is string => !!x)
}

const isLive = (o: Order) => o.id.startsWith('ord_live_') || o.id === 'ord_table12_round1'

// Opening hours: Mon–Wed 07:00–23:30, Thu–Fri 07:00–01:00, Sat 08:00–01:00, Sun 08:00–23:30.
// 21 December 2026 is a Monday.
const CASES = [
  { label: 'Mon 07:00, doors just opened', at: '2026-12-21T07:00:00+04:00', live: false },
  { label: 'Mon 11:00', at: '2026-12-21T11:00:00+04:00', live: true },
  { label: 'Mon 15:00', at: '2026-12-21T15:00:00+04:00', live: true },
  { label: 'Mon 23:30, closing time', at: '2026-12-21T23:30:00+04:00', live: false },
  { label: 'Fri 00:30, Thursday late service', at: '2026-12-25T00:30:00+04:00', live: true },
  { label: 'Sat 05:00, closed after a late night', at: '2026-12-26T05:00:00+04:00', live: false },
] as const

describe.each(CASES)('seed at $label (Dubai)', ({ at, live }) => {
  const now = Date.parse(at)
  let db: MockDb
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    db = createSeed(1)
    vi.useRealTimers()
  })

  it('keeps every order inside opening hours and in the past', () => {
    const hours = db.profile.openingHours
    const outside = db.orders.flatMap((o) =>
      moments(o)
        .filter((m) => !isOpenAt(hours, new Date(m)) || Date.parse(m) > now)
        .map((m) => `${o.id} ${m}`),
    )
    expect(outside).toEqual([])
    expect(db.orders.length).toBeGreaterThan(100)
  })

  it(live ? 'runs a live service' : 'has nothing in progress', () => {
    const liveOrders = db.orders.filter(isLive)
    const openTables = db.shop.tables.filter((t) => t.session)
    const cooking = liveOrders.flatMap((o) =>
      o.items.filter((i) => i.sentAt && ['new', 'preparing'].includes(i.kitchenStatus)),
    )
    const onTheRoad = liveOrders.filter((o) => o.delivery && o.delivery.status !== 'delivered')
    const openShifts = db.ops.shifts.filter((s) => s.status === 'open')
    if (live) {
      expect(liveOrders.length).toBeGreaterThan(10)
      expect(openTables.length).toBeGreaterThan(3)
      expect(cooking.length).toBeGreaterThan(3)
      expect(onTheRoad.length).toBeGreaterThan(0)
      expect(openShifts.length).toBeGreaterThan(0)
    } else {
      expect(liveOrders).toEqual([])
      expect(openTables).toEqual([])
      expect(db.ops.calls).toEqual([])
    }
  })
})
