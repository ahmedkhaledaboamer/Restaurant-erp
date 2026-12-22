import { describe, expect, it } from 'vitest'
import {
  changePercent,
  contiguousHours,
  dashboardVariant,
  heatmapGrid,
  rangeFor,
  resolvePeriod,
  topBottom,
} from './dashboard'

describe('rangeFor', () => {
  it('resolves presets relative to today', () => {
    expect(rangeFor('today', '2026-12-22')).toEqual({ from: '2026-12-22', to: '2026-12-22' })
    expect(rangeFor('yesterday', '2026-03-01')).toEqual({ from: '2026-02-28', to: '2026-02-28' })
    expect(rangeFor('last7', '2026-12-22')).toEqual({ from: '2026-12-16', to: '2026-12-22' })
    expect(rangeFor('thisMonth', '2026-12-22')).toEqual({ from: '2026-12-01', to: '2026-12-22' })
    expect(rangeFor('lastMonth', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' })
  })
})

describe('dashboardVariant', () => {
  const as = (...perms: string[]) => dashboardVariant((p) => perms.includes(p))
  it('derives the variant from permissions', () => {
    expect(as('accounting.view', 'settings.edit', 'roles.edit', 'pos.view')).toBe('owner')
    expect(as('accounting.view', 'reports.view', 'orders.view')).toBe('accountant')
    expect(as('kds.view', 'inventory.view', 'dashboard.view')).toBe('chef')
    expect(as('pos.view', 'reports.view', 'accounting.view')).toBe('manager')
    expect(as('pos.view', 'dashboard.view')).toBe('manager')
  })
})

describe('changePercent', () => {
  it('compares against the previous value', () => {
    expect(changePercent(120, 100)).toBe(20)
    expect(changePercent(-50, -100)).toBe(50)
    expect(changePercent(10, 0)).toBeNull()
    expect(changePercent(10, null)).toBeNull()
  })
})

describe('heatmapGrid', () => {
  it('averages per weekday occurrence and keeps only trading hours', () => {
    const grid = heatmapGrid(
      [
        { weekday: 0, hour: 9, netSales: 200, orders: 4 },
        { weekday: 0, hour: 12, netSales: 800, orders: 10 },
        { weekday: 4, hour: 12, netSales: 300, orders: 3 },
      ],
      [2, 1, 1, 1, 1, 1, 1],
    )
    expect(grid.hours).toEqual([9, 10, 11, 12])
    expect(grid.rows).toHaveLength(7)
    const mon = grid.rows[0]!.cells
    expect(mon[0]).toMatchObject({ hour: 9, average: 100, orders: 2 })
    expect(mon[3]).toMatchObject({ hour: 12, average: 400, intensity: 1 })
    expect(grid.rows[4]!.cells[3]!.intensity).toBe(0.75)
    expect(heatmapGrid([], [1, 1, 1, 1, 1, 1, 1]).hours).toEqual([])
  })
})

describe('topBottom', () => {
  it('splits best and worst without overlap', () => {
    const items = [5, 1, 9, 3, 7].map((v) => ({ v }))
    const r = topBottom(items, (i) => i.v, 2)
    expect(r.top.map((i) => i.v)).toEqual([9, 7])
    expect(r.bottom.map((i) => i.v)).toEqual([1, 3])
    expect(topBottom(items.slice(0, 3), (i) => i.v, 2).bottom.map((i) => i.v)).toEqual([1])
  })
})

describe('resolvePeriod', () => {
  const today = '2026-12-22'
  it('uses the preset, or the fallback for missing/unknown presets', () => {
    expect(resolvePeriod({ range: 'last7' }, today, 'today')).toEqual({
      preset: 'last7',
      from: '2026-12-16',
      to: today,
    })
    expect(resolvePeriod({}, today, 'last30').from).toBe('2026-11-23')
    expect(resolvePeriod({ range: 'bogus' }, today, 'today').preset).toBe('today')
  })

  it('orders custom dates, caps them at today and needs both ends', () => {
    expect(
      resolvePeriod({ range: 'custom', from: '2026-12-31', to: '2026-12-01' }, today, 'today'),
    ).toEqual({ preset: 'custom', from: '2026-12-01', to: today })
    expect(resolvePeriod({ range: 'custom', from: '2026-12-01' }, today, 'last7').preset).toBe(
      'last7',
    )
  })
})

describe('contiguousHours', () => {
  const empty = (hour: number) => ({ hour, v: 0 })
  it('trims quiet edges and fills the gaps between busy hours', () => {
    const rows = [
      { hour: 9, v: 0 },
      { hour: 13, v: 4 },
      { hour: 11, v: 2 },
      { hour: 20, v: 0 },
    ]
    expect(contiguousHours(rows, (r) => r.v > 0, empty)).toEqual([
      { hour: 11, v: 2 },
      { hour: 12, v: 0 },
      { hour: 13, v: 4 },
    ])
  })
  it('is empty when no hour has data', () => {
    expect(contiguousHours([{ hour: 3, v: 0 }], (r) => r.v > 0, empty)).toEqual([])
  })
})
