import { describe, expect, it } from 'vitest'
import { buildEndOfDay, type EodInput, eodShareText, type EodTextFormat } from './end-of-day'

const input: EodInput = {
  date: '2026-12-21',
  sales: {
    netSales: 12000,
    grossSales: 13500,
    discounts: 300,
    refunds: 50,
    voids: 20,
    vat: 600,
    tips: 150,
    orders: 240,
    guests: 410,
    averageTicket: 50,
    foodCostPct: 31.2,
    labourCostPct: null,
  },
  previous: { netSales: 10000, orders: 250 },
  channels: [
    { key: 'dine_in', netSales: 6000 },
    { key: 'delivery', netSales: 0 },
    { key: 'takeaway', netSales: 2000 },
    { key: 'aggregator', netSales: 4000 },
  ],
  payments: [
    { key: 'cash', amount: 3000 },
    { key: 'card', amount: 9000 },
  ],
  items: [
    { name: 'A', qty: 10, netSales: 100 },
    { name: 'B', qty: 3, netSales: 900 },
    { name: 'C', qty: 1, netSales: 50 },
    { name: 'D', qty: 1, netSales: 60 },
    { name: 'E', qty: 1, netSales: 70 },
    { name: 'F', qty: 1, netSales: 80 },
  ],
  hourly: [
    { hour: 13, netSales: 1800 },
    { hour: 20, netSales: 2400 },
    { hour: 21, netSales: 2100 },
  ],
  shifts: [
    { status: 'closed', difference: -5 },
    { status: 'closed', difference: 2.5 },
    { status: 'open', difference: null },
  ],
  waste: 85,
  reservations: [
    { status: 'completed', partySize: 4 },
    { status: 'noShow', partySize: 2 },
    { status: 'cancelled', partySize: 8 },
  ],
  reviews: { average: 4.6, count: 12 },
}

const fmt: EodTextFormat = {
  label: (key, vars) => (vars ? `${key}${JSON.stringify(vars)}` : key),
  channel: (k) => `ch:${k}`,
  payment: (k) => `pay:${k}`,
  money: (n) => `AED ${n.toFixed(2)}`,
  num: (n) => String(n),
  pct: (n) => `${n}%`,
  signedPct: (n) => `${n > 0 ? '+' : ''}${n}%`,
  date: (iso) => iso,
  hour: (h) => `${String(h).padStart(2, '0')}:00`,
}

describe('buildEndOfDay', () => {
  it('derives changes, shares, peak hour, cash-up and guest figures', () => {
    const s = buildEndOfDay(input)
    expect(s.change).toBe(20)
    expect(s.ordersChange).toBe(-4)
    expect(s.channels.map((c) => [c.key, c.share])).toEqual([
      ['dine_in', 50],
      ['aggregator', 33.3],
      ['takeaway', 16.7],
    ])
    expect(s.payments[0]).toEqual({ key: 'card', value: 9000, share: 75 })
    expect(s.topItems.map((i) => i.name)).toEqual(['B', 'A', 'F', 'E', 'D'])
    expect(s.peakHour).toEqual({ hour: 20, netSales: 2400 })
    expect(s.cash).toEqual({ closed: 2, open: 1, difference: -2.5 })
    expect(s.reservations).toEqual({ bookings: 2, covers: 6, noShows: 1 })
  })

  it('leaves out what the user cannot see or what did not happen', () => {
    const s = buildEndOfDay({
      ...input,
      previous: null,
      shifts: null,
      reservations: null,
      reviews: { average: 0, count: 0 },
      hourly: [],
    })
    expect(s.change).toBeNull()
    expect(s.cash).toBeNull()
    expect(s.reservations).toBeNull()
    expect(s.reviews).toBeNull()
    expect(s.peakHour).toBeNull()
  })
})

describe('eodShareText', () => {
  it('writes a WhatsApp message with bold headings and every section', () => {
    const text = eodShareText(buildEndOfDay(input), 'Downtown', fmt)
    const lines = text.split('\n')
    expect(lines[0]).toBe('*title* · Downtown · 2026-12-21')
    expect(text).toContain('netSales: *AED 12000.00* (+20% vsLastWeek)')
    expect(text).toContain('foodCost: 31.2%')
    expect(text).not.toContain('labourCost')
    expect(text).toContain('peakHour: 20:00 (AED 2400.00)')
    expect(text).toContain('• ch:dine_in: AED 6000.00 (50%)')
    expect(text).toContain('1. B × 3 · AED 900.00')
    expect(text).toContain('cashDifference{"count":2,"amount":"AED -2.50"}')
    expect(text).toContain('cashOpen{"count":1}')
    expect(text).toContain('reservations{"count":2,"covers":"6","noShows":"1"}')
  })

  it('drops empty sections', () => {
    const text = eodShareText(
      buildEndOfDay({
        ...input,
        channels: [],
        payments: [],
        items: [],
        shifts: null,
        waste: null,
        reservations: null,
        reviews: null,
      }),
      'All branches',
      fmt,
    )
    expect(text).not.toContain('*channels*')
    expect(text).not.toContain('*operations*')
    expect(text).not.toContain('*topItems*')
  })
})
