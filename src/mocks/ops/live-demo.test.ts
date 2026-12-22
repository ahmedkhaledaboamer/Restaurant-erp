import { beforeAll, describe, expect, it, vi } from 'vitest'
import { db, setDb } from '../db'
import { createSeed } from '../seed'
import { liveServiceStatus, startLiveService } from './live-demo'

const MIN = 60_000
// Monday 21 December 2026, 23:45 in Dubai: closed (Mon–Wed close at 23:30)
const now = Date.parse('2026-12-21T23:45:00+04:00')

describe('demo action: start a live service now', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    setDb(createSeed(1))
    vi.useRealTimers()
  })

  it('starts from a closed, quiet restaurant', () => {
    expect(liveServiceStatus(now)).toMatchObject({ open: false, activeOrders: 0 })
  })

  it('adds a fresh live service, whatever the opening hours', () => {
    const before = new Set(db.orders.map((o) => o.id))
    const result = startLiveService(now)
    expect(result.orders).toBeGreaterThan(10)
    expect(result.tables).toBeGreaterThanOrEqual(7)
    expect(result.tickets).toBeGreaterThan(3)
    expect(result.deliveries).toBeGreaterThan(2)

    const added = db.orders.filter((o) => !before.has(o.id))
    expect(added).toHaveLength(result.orders)
    // Timestamped from now: the KDS and table timers read minutes, not hours
    for (const order of added) {
      expect(Date.parse(order.createdAt)).toBeLessThanOrEqual(now)
      expect(Date.parse(order.createdAt)).toBeGreaterThan(now - 75 * MIN)
    }
    const dxb = db.shop.tables.filter((t) => t.branchId === result.branchId)
    expect(dxb.find((t) => t.number === 12)?.session).not.toBeNull()
    expect(db.ops.shifts.some((s) => s.branchId === result.branchId && s.status === 'open')).toBe(
      true,
    )
    expect(db.ops.calls.filter((c) => !c.doneAt)).toHaveLength(2)
    expect(liveServiceStatus(now).activeOrders).toBeGreaterThan(10)
  })

  it('refuses to start a second one while the first is running', async () => {
    let thrown: unknown
    try {
      startLiveService(now + MIN)
    } catch (e) {
      thrown = e
    }
    expect(thrown).toBeInstanceOf(Response)
    expect((thrown as Response).status).toBe(409)
    expect(await (thrown as Response).json()).toMatchObject({ code: 'LIVE_SERVICE_RUNNING' })
  })
})
