/** Pure helpers behind the main dashboard: date presets, the role variant and chart shaping. */

export const DASHBOARD_RANGES = [
  'today',
  'yesterday',
  'last7',
  'last30',
  'thisMonth',
  'lastMonth',
] as const
export type DashboardRange = (typeof DASHBOARD_RANGES)[number]

const pad = (n: number) => String(n).padStart(2, '0')
const toIso = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
const parse = (iso: string) => new Date(`${iso}T00:00:00Z`)
export const shiftDays = (iso: string, days: number) => {
  const d = parse(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return toIso(d)
}

/** Inclusive yyyy-MM-dd range for a preset, relative to today (Dubai). */
export function rangeFor(preset: DashboardRange, today: string): { from: string; to: string } {
  switch (preset) {
    case 'today':
      return { from: today, to: today }
    case 'yesterday': {
      const y = shiftDays(today, -1)
      return { from: y, to: y }
    }
    case 'last7':
      return { from: shiftDays(today, -6), to: today }
    case 'last30':
      return { from: shiftDays(today, -29), to: today }
    case 'thisMonth':
      return { from: `${today.slice(0, 7)}-01`, to: today }
    case 'lastMonth': {
      const firstOfThis = parse(`${today.slice(0, 7)}-01`)
      firstOfThis.setUTCDate(0)
      const end = toIso(firstOfThis)
      return { from: `${end.slice(0, 7)}-01`, to: end }
    }
  }
}

/**
 * The period a screen shows from its URL search: a preset, or custom dates (swapped when entered
 * backwards). Unknown or incomplete input falls back to the screen's default preset.
 */
export function resolvePeriod(
  search: { range?: string; from?: string; to?: string },
  today: string,
  fallback: DashboardRange,
): { preset: DashboardRange | 'custom'; from: string; to: string } {
  if (search.range === 'custom' && search.from && search.to) {
    const [from, to] =
      search.from <= search.to ? [search.from, search.to] : [search.to, search.from]
    return { preset: 'custom', from, to: to > today ? today : to }
  }
  const preset = (DASHBOARD_RANGES as readonly string[]).includes(search.range ?? '')
    ? (search.range as DashboardRange)
    : fallback
  return { preset, ...rangeFor(preset, today) }
}

export type DashboardVariant = 'owner' | 'manager' | 'chef' | 'accountant'

/**
 * Which dashboard a user gets, from their permissions (custom roles fall into the closest one):
 * finance without the till → accountant; the kitchen without sales or finance → chef; full
 * settings + finance → owner; everyone else → manager.
 */
export function dashboardVariant(can: (permission: string) => boolean): DashboardVariant {
  const finance = can('accounting.view')
  const sales = can('pos.view') || can('tables.view')
  if (finance && can('settings.edit') && can('roles.edit')) return 'owner'
  if (finance && !sales) return 'accountant'
  if (can('kds.view') && !finance && !can('reports.view') && !sales) return 'chef'
  return 'manager'
}

/** % change against the comparison; null when there is nothing meaningful to compare with. */
export function changePercent(current: number | null, previous: number | null | undefined) {
  if (current == null || previous == null || Math.abs(previous) < 1e-9) return null
  return ((current - previous) / Math.abs(previous)) * 100
}

export interface HeatCell {
  hour: number
  /** Average net sales for this weekday and hour (per occurrence of the weekday) */
  average: number
  orders: number
  /** 0 … 1 against the busiest cell */
  intensity: number
}

/**
 * Weekday × hour grid of average sales. Only the hours that trade at all are kept, so the grid
 * is not mostly empty columns. Weekdays: 0 = Monday.
 */
export function heatmapGrid(
  cells: { weekday: number; hour: number; netSales: number; orders: number }[],
  weekdayCounts: number[],
) {
  const traded = cells.filter((c) => c.netSales > 0 || c.orders > 0)
  if (!traded.length)
    return { hours: [] as number[], rows: [] as { weekday: number; cells: HeatCell[] }[], max: 0 }
  const minHour = Math.min(...traded.map((c) => c.hour))
  const maxHour = Math.max(...traded.map((c) => c.hour))
  const hours = Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i)
  const byKey = new Map(cells.map((c) => [`${c.weekday}:${c.hour}`, c]))
  let max = 0
  const rows = Array.from({ length: 7 }, (_, weekday) => {
    const n = Math.max(1, weekdayCounts[weekday] ?? 0)
    const row = hours.map((hour) => {
      const c = byKey.get(`${weekday}:${hour}`)
      const average = (c?.netSales ?? 0) / n
      max = Math.max(max, average)
      return { hour, average, orders: (c?.orders ?? 0) / n, intensity: 0 }
    })
    return { weekday, cells: row }
  })
  for (const r of rows) for (const c of r.cells) c.intensity = max ? c.average / max : 0
  return { hours, rows, max }
}

/** Best and worst sellers by a metric (worst excludes anything already in the best list). */
export function topBottom<T>(items: readonly T[], metric: (item: T) => number, n = 5) {
  const sorted = [...items].sort((a, b) => metric(b) - metric(a))
  const top = sorted.slice(0, n)
  const bottom = sorted.slice(top.length).reverse().slice(0, n)
  return { top, bottom }
}

/**
 * Hour rows from the first to the last hour that has data, sorted, with the quiet hours in between
 * filled in, so an hourly axis never skips an hour (a missing row reads as closed, not as adjacent).
 */
export function contiguousHours<T extends { hour: number }>(
  rows: readonly T[],
  hasData: (row: T) => boolean,
  empty: (hour: number) => T,
): T[] {
  const busy = rows.filter(hasData).map((r) => r.hour)
  if (!busy.length) return []
  const first = Math.min(...busy)
  const last = Math.max(...busy)
  const byHour = new Map(rows.map((r) => [r.hour, r]))
  return Array.from(
    { length: last - first + 1 },
    (_, i) => byHour.get(first + i) ?? empty(first + i),
  )
}
