/**
 * End-of-day summary: one day's sales, mix, cash-up, kitchen and guest figures, and the plain-text
 * message the manager shares on WhatsApp. Pure — the page gathers the data, this shapes it.
 */
import { percentOf } from './report-engine'

export interface EodSales {
  netSales: number
  grossSales: number
  discounts: number
  refunds: number
  voids: number
  vat: number
  tips: number
  orders: number
  guests: number
  averageTicket: number
  foodCostPct: number | null
  labourCostPct: number | null
}

export interface EodInput {
  date: string
  sales: EodSales
  /** Same weekday a week earlier (null when not available) */
  previous: Pick<EodSales, 'netSales' | 'orders'> | null
  channels: { key: string; netSales: number }[]
  payments: { key: string; amount: number }[]
  items: { name: string; qty: number; netSales: number }[]
  hourly: { hour: number; netSales: number }[]
  /** POS shifts of the day (null when the user cannot see shifts) */
  shifts: { status: 'open' | 'closed'; difference: number | null }[] | null
  waste: number | null
  reservations: { status: string; partySize: number }[] | null
  reviews: { average: number; count: number } | null
}

export interface EodShare {
  key: string
  value: number
  share: number | null
}

export interface EodSummary {
  date: string
  sales: EodSales
  /** Net sales change against the same weekday last week, in % */
  change: number | null
  ordersChange: number | null
  channels: EodShare[]
  payments: EodShare[]
  topItems: { name: string; qty: number; netSales: number }[]
  peakHour: { hour: number; netSales: number } | null
  cash: { closed: number; open: number; difference: number } | null
  waste: number | null
  reservations: { bookings: number; covers: number; noShows: number } | null
  reviews: { average: number; count: number } | null
}

const r2 = (n: number) => Math.round(n * 100) / 100
const change = (cur: number, prev: number | undefined) =>
  prev === undefined || Math.abs(prev) < 1 ? null : Math.round(((cur - prev) / prev) * 1000) / 10

function shares(rows: { key: string; value: number }[]): EodShare[] {
  const total = rows.reduce((s, r) => s + r.value, 0)
  return rows
    .filter((r) => r.value > 0)
    .map((r) => ({ key: r.key, value: r2(r.value), share: percentOf(r.value, total) }))
    .sort((a, b) => b.value - a.value)
}

export function buildEndOfDay(input: EodInput): EodSummary {
  const peak = input.hourly.reduce<{ hour: number; netSales: number } | null>(
    (best, h) => (h.netSales > 0 && (!best || h.netSales > best.netSales) ? h : best),
    null,
  )
  const closed = input.shifts?.filter((s) => s.status === 'closed') ?? []
  const live = input.reservations?.filter((r) => r.status !== 'cancelled') ?? []
  return {
    date: input.date,
    sales: input.sales,
    change: change(input.sales.netSales, input.previous?.netSales),
    ordersChange: change(input.sales.orders, input.previous?.orders),
    channels: shares(input.channels.map((c) => ({ key: c.key, value: c.netSales }))),
    payments: shares(input.payments.map((p) => ({ key: p.key, value: p.amount }))),
    topItems: [...input.items].sort((a, b) => b.netSales - a.netSales).slice(0, 5),
    peakHour: peak ? { hour: peak.hour, netSales: r2(peak.netSales) } : null,
    cash: input.shifts
      ? {
          closed: closed.length,
          open: input.shifts.length - closed.length,
          difference: r2(closed.reduce((s, x) => s + (x.difference ?? 0), 0)),
        }
      : null,
    waste: input.waste,
    reservations: input.reservations
      ? {
          bookings: live.length,
          covers: live.reduce((s, r) => s + r.partySize, 0),
          noShows: live.filter((r) => r.status === 'noShow').length,
        }
      : null,
    reviews: input.reviews && input.reviews.count > 0 ? input.reviews : null,
  }
}

export interface EodTextFormat {
  /** Translated label: `rep.eod.share.<key>` */
  label: (key: string, vars?: Record<string, string | number>) => string
  channel: (key: string) => string
  payment: (key: string) => string
  money: (n: number) => string
  num: (n: number) => string
  pct: (n: number) => string
  signedPct: (n: number) => string
  date: (iso: string) => string
  hour: (h: number) => string
}

/** WhatsApp-ready text (*bold* headings, one figure per line, no empty sections). */
export function eodShareText(s: EodSummary, branch: string, x: EodTextFormat): string {
  const lines: string[] = []
  const vs = (n: number | null) =>
    n === null ? '' : ` (${x.signedPct(n)} ${x.label('vsLastWeek')})`
  lines.push(`*${x.label('title')}* · ${branch} · ${x.date(s.date)}`)
  lines.push('')
  lines.push(`${x.label('netSales')}: *${x.money(s.sales.netSales)}*${vs(s.change)}`)
  lines.push(
    `${x.label('orders')}: ${x.num(s.sales.orders)}${vs(s.ordersChange)} · ${x.label('guests')}: ${x.num(s.sales.guests)}`,
  )
  lines.push(`${x.label('averageTicket')}: ${x.money(s.sales.averageTicket)}`)
  lines.push(
    `${x.label('discounts')}: ${x.money(s.sales.discounts)} · ${x.label('refunds')}: ${x.money(s.sales.refunds)} · ${x.label('voids')}: ${x.money(s.sales.voids)}`,
  )
  const costs = [
    s.sales.foodCostPct !== null ? `${x.label('foodCost')}: ${x.pct(s.sales.foodCostPct)}` : null,
    s.sales.labourCostPct !== null
      ? `${x.label('labourCost')}: ${x.pct(s.sales.labourCostPct)}`
      : null,
  ].filter(Boolean)
  if (costs.length) lines.push(costs.join(' · '))
  if (s.peakHour)
    lines.push(
      `${x.label('peakHour')}: ${x.hour(s.peakHour.hour)} (${x.money(s.peakHour.netSales)})`,
    )

  const section = (title: string, rows: string[]) => {
    if (!rows.length) return
    lines.push('', `*${title}*`, ...rows)
  }
  section(
    x.label('channels'),
    s.channels.map(
      (c) =>
        `• ${x.channel(c.key)}: ${x.money(c.value)}${c.share !== null ? ` (${x.pct(c.share)})` : ''}`,
    ),
  )
  section(
    x.label('payments'),
    s.payments.map((p) => `• ${x.payment(p.key)}: ${x.money(p.value)}`),
  )
  section(
    x.label('topItems'),
    s.topItems.map((i, n) => `${n + 1}. ${i.name} × ${x.num(i.qty)} · ${x.money(i.netSales)}`),
  )

  const ops: string[] = []
  if (s.cash) {
    ops.push(
      s.cash.closed === 0
        ? x.label('cashNone')
        : Math.abs(s.cash.difference) < 0.005
          ? x.label('cashBalanced', { count: s.cash.closed })
          : x.label('cashDifference', { count: s.cash.closed, amount: x.money(s.cash.difference) }),
    )
    if (s.cash.open > 0) ops.push(x.label('cashOpen', { count: s.cash.open }))
  }
  if (s.waste !== null) ops.push(`${x.label('waste')}: ${x.money(s.waste)}`)
  if (s.reservations)
    ops.push(
      x.label('reservations', {
        count: s.reservations.bookings,
        covers: x.num(s.reservations.covers),
        noShows: x.num(s.reservations.noShows),
      }),
    )
  if (s.reviews)
    ops.push(x.label('reviews', { average: x.num(s.reviews.average), count: s.reviews.count }))
  section(x.label('operations'), ops)
  return lines.join('\n')
}
