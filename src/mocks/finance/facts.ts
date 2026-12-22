/**
 * Sales facts: one record per branch and day, merged from the summarised history (before the
 * live order log starts) and the real orders in `db.orders`. Every analytics figure, the
 * automatic journal entries and the VAT return read from here, so they always agree.
 */
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import {
  AGGREGATORS,
  type Aggregator,
  type Order,
  POS_ORDER_TYPES,
  type PosOrderType,
  STATIONS,
  type Station,
} from '@/features/orders/schemas/order.schema'
import type { BackOfficeDb } from '../back-office/types'
import type { SalesDayRec } from './types'

export const DAY_MS = 86_400_000
const DUBAI_MS = 4 * 3_600_000

export const dubaiDate = (ms: number) => new Date(ms + DUBAI_MS).toISOString().slice(0, 10)
export const dubaiHour = (ms: number) => new Date(ms + DUBAI_MS).getUTCHours()
export const dayStartMs = (date: string) => Date.parse(`${date}T00:00:00+04:00`)
export const addDays = (date: string, days: number) =>
  dubaiDate(dayStartMs(date) + days * DAY_MS + 3_600_000)
/** 0 = Monday … 6 = Sunday */
export const weekdayOf = (date: string) => (new Date(`${date}T12:00:00+04:00`).getUTCDay() + 6) % 7
export const daysBetween = (from: string, to: string) =>
  Math.round((dayStartMs(to) - dayStartMs(from)) / DAY_MS) + 1
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export function eachDay(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

/** Stable pseudo-random number in [0, 1) for a text key. */
export function hash01(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export interface ItemFact {
  qty: number
  /** Menu value incl. VAT */
  gross: number
}

export interface DayFacts {
  date: string
  branchId: string
  orders: number
  guests: number
  gross: number
  discounts: number
  serviceCharge: number
  deliveryFees: number
  total: number
  vat: number
  refunds: number
  refundsVat: number
  /** How refunds were paid back (summarised days refund to card) */
  refundsBy: { cash: number; card: number; online: number }
  tips: number
  voids: number
  channels: Record<PosOrderType, { orders: number; total: number }>
  aggregators: Record<Aggregator, { orders: number; total: number }>
  /** Amounts that settle the day's total, by how they were collected */
  payments: { cash: number; card: number; online: number; aggregator: number }
  hours: number[]
  hourOrders: number[]
  prepSum: number
  prepCount: number
  stations: Record<Station, { sum: number; count: number }>
  prepHours: { sum: number; count: number }[]
  items: Map<string, ItemFact>
  /** Includes summarised history */
  summary: boolean
}

export interface FactsSource {
  orders: readonly Order[]
  history: readonly SalesDayRec[]
  hours: Readonly<Record<string, number[]>>
  items: readonly MenuItem[]
  bo: BackOfficeDb | null
  vatRate: number
}

const blank = (date: string, branchId: string): DayFacts => ({
  date,
  branchId,
  orders: 0,
  guests: 0,
  gross: 0,
  discounts: 0,
  serviceCharge: 0,
  deliveryFees: 0,
  total: 0,
  vat: 0,
  refunds: 0,
  refundsVat: 0,
  refundsBy: { cash: 0, card: 0, online: 0 },
  tips: 0,
  voids: 0,
  channels: Object.fromEntries(
    POS_ORDER_TYPES.map((t) => [t, { orders: 0, total: 0 }]),
  ) as DayFacts['channels'],
  aggregators: Object.fromEntries(
    AGGREGATORS.map((a) => [a, { orders: 0, total: 0 }]),
  ) as DayFacts['aggregators'],
  payments: { cash: 0, card: 0, online: 0, aggregator: 0 },
  hours: new Array<number>(24).fill(0),
  hourOrders: new Array<number>(24).fill(0),
  prepSum: 0,
  prepCount: 0,
  stations: Object.fromEntries(
    STATIONS.map((s) => [s, { sum: 0, count: 0 }]),
  ) as DayFacts['stations'],
  prepHours: Array.from({ length: 24 }, () => ({ sum: 0, count: 0 })),
  items: new Map(),
  summary: false,
})

/* ─── Menu keys (item or item:size) ─────────────────────────────────────── */

export interface MenuKey {
  key: string
  item: MenuItem
  sizeId: string | null
  price: number
  /** Relative popularity used to spread summarised sales over the menu */
  weight: number
}

const keyCache = new WeakMap<readonly MenuItem[], MenuKey[]>()
export function menuKeys(items: readonly MenuItem[]): MenuKey[] {
  const cached = keyCache.get(items)
  if (cached) return cached
  const keys: MenuKey[] = []
  for (const item of items) {
    if (!item.sizes.length)
      keys.push({ key: item.id, item, sizeId: null, price: item.price, weight: item.popularity })
    const splits = item.sizes.length === 3 ? [0.3, 0.5, 0.2] : [0.65, 0.35]
    item.sizes.forEach((s, i) =>
      keys.push({
        key: `${item.id}:${s.id}`,
        item,
        sizeId: s.id,
        price: s.price,
        weight: item.popularity * (splits[i] ?? 0.2),
      }),
    )
  }
  keyCache.set(items, keys)
  return keys
}

/* ─── History ───────────────────────────────────────────────────────────── */

export const boBranchId = (bo: BackOfficeDb | null) => bo?.stores[0]?.branchId ?? null

/** Spreads a summarised day over the menu: the back office's portions where it has them. */
function historyItems(src: FactsSource, rec: SalesDayRec): Map<string, ItemFact> {
  const keys = menuKeys(src.items)
  const qty = new Map<string, number>()
  const sold = src.bo && rec.b === boBranchId(src.bo) ? src.bo.sales.days[rec.d] : undefined
  if (sold && src.bo) {
    src.bo.sales.keys.forEach((key, i) => {
      if (sold[i]) qty.set(key, sold[i]!)
    })
  } else {
    for (const k of keys)
      qty.set(k.key, k.weight * (0.6 + 0.8 * hash01(`${rec.b}|${rec.d}|${k.key}`)))
  }
  const priceOf = new Map(keys.map((k) => [k.key, k.price]))
  let value = 0
  for (const [key, q] of qty) value += q * (priceOf.get(key) ?? 0)
  const scale = value > 0 ? rec.gs / value : 0
  const out = new Map<string, ItemFact>()
  for (const [key, q] of qty) {
    const price = priceOf.get(key)
    if (!price) continue
    const n = q * scale
    out.set(key, { qty: n, gross: n * price })
  }
  return out
}

function addHistory(f: DayFacts, rec: SalesDayRec, src: FactsSource, withItems: boolean) {
  f.summary = true
  f.orders += rec.o
  f.guests += rec.g
  f.gross += rec.gs
  f.discounts += rec.ds
  f.serviceCharge += rec.sc
  f.deliveryFees += rec.df
  f.total += rec.t
  f.vat += rec.v
  f.refunds += rec.rf
  f.refundsVat += (rec.rf * src.vatRate) / (100 + src.vatRate)
  f.refundsBy.card += rec.rf
  f.tips += rec.tp
  f.voids += rec.vd
  POS_ORDER_TYPES.forEach((t, i) => {
    f.channels[t].orders += rec.ch[i * 2] ?? 0
    f.channels[t].total += rec.ch[i * 2 + 1] ?? 0
  })
  AGGREGATORS.forEach((a, i) => {
    f.aggregators[a].orders += rec.ag[i * 2] ?? 0
    f.aggregators[a].total += rec.ag[i * 2 + 1] ?? 0
    f.payments.aggregator += rec.ag[i * 2 + 1] ?? 0
  })
  f.payments.cash += rec.pm[0] ?? 0
  f.payments.card += rec.pm[1] ?? 0
  f.payments.online += rec.pm[2] ?? 0
  const curve = src.hours[rec.b]
  if (curve) {
    const noisy = curve.map(
      (share, hour) => share * (0.8 + 0.4 * hash01(`${rec.b}|${rec.d}|h${hour}`)),
    )
    const sum = noisy.reduce((s, v) => s + v, 0) || 1
    noisy.forEach((v, hour) => {
      f.hours[hour]! += (rec.t * v) / sum
      f.hourOrders[hour]! += (rec.o * v) / sum
    })
  }
  f.prepSum += rec.pt * rec.pc
  f.prepCount += rec.pc
  if (withItems) {
    for (const [key, item] of historyItems(src, rec)) {
      const cur = f.items.get(key)
      f.items.set(key, cur ? { qty: cur.qty + item.qty, gross: cur.gross + item.gross } : item)
    }
  }
}

/* ─── Live orders ───────────────────────────────────────────────────────── */

export const isAggregator = (source: string): source is Aggregator =>
  (AGGREGATORS as readonly string[]).includes(source)

/** A sale counts once it is fully paid. */
export const countsAsSale = (o: Order) => o.status === 'paid'

function addOrder(f: DayFacts, o: Order, vatRate: number, withItems: boolean) {
  const t = o.totals
  f.orders += 1
  f.guests += Math.max(1, o.guests || 0)
  f.gross += t.subtotal
  f.discounts += t.discount
  f.serviceCharge += t.serviceCharge
  f.deliveryFees += t.deliveryFee
  f.total += t.total
  f.vat += t.vat
  f.refunds += t.refunded
  f.refundsVat += (t.refunded * vatRate) / (100 + vatRate)
  if (t.refunded > 0) {
    const listed = o.refunds.reduce((s, r) => s + r.amount, 0)
    if (listed > 0)
      for (const r of o.refunds) f.refundsBy[r.method] += (t.refunded * r.amount) / listed
    else f.refundsBy.card += t.refunded
  }
  f.tips += t.tips
  f.channels[o.type].orders += 1
  f.channels[o.type].total += t.total
  if (isAggregator(o.source)) {
    f.aggregators[o.source].orders += 1
    f.aggregators[o.source].total += t.total
    f.payments.aggregator += t.total
  } else {
    const by = { cash: 0, card: 0, online: 0 }
    for (const p of o.payments) by[p.method] += p.amount
    const sum = by.cash + by.card + by.online
    if (sum <= 0) f.payments.card += t.total
    else
      for (const m of ['cash', 'card', 'online'] as const) f.payments[m] += (t.total * by[m]) / sum
  }
  const created = Date.parse(o.createdAt)
  const hour = dubaiHour(created)
  f.hours[hour]! += t.total
  f.hourOrders[hour]! += 1
  for (const line of o.items) {
    if (line.kitchenStatus === 'voided') {
      f.voids += line.unitPrice * line.quantity
      continue
    }
    if (line.sentAt && line.readyAt) {
      const minutes = (Date.parse(line.readyAt) - Date.parse(line.sentAt)) / 60_000
      if (minutes > 0 && minutes < 180) {
        f.prepSum += minutes
        f.prepCount += 1
        f.stations[line.station].sum += minutes
        f.stations[line.station].count += 1
        const ph = f.prepHours[dubaiHour(Date.parse(line.sentAt))]!
        ph.sum += minutes
        ph.count += 1
      }
    }
    if (withItems) {
      const key = line.sizeId ? `${line.itemId}:${line.sizeId}` : line.itemId
      const cur = f.items.get(key) ?? { qty: 0, gross: 0 }
      f.items.set(key, {
        qty: cur.qty + line.quantity,
        gross: cur.gross + line.unitPrice * line.quantity,
      })
    }
  }
}

/* ─── Collect ───────────────────────────────────────────────────────────── */

export interface FactsQuery {
  from: string
  to: string
  /** null = every branch */
  branchIds?: readonly string[] | null
  withItems?: boolean
}

export function collectFacts(src: FactsSource, q: FactsQuery): DayFacts[] {
  const wanted = q.branchIds ? new Set(q.branchIds) : null
  const map = new Map<string, DayFacts>()
  const get = (date: string, branchId: string) => {
    const key = `${branchId}|${date}`
    let f = map.get(key)
    if (!f) map.set(key, (f = blank(date, branchId)))
    return f
  }
  for (const rec of src.history) {
    if (rec.d < q.from || rec.d > q.to || (wanted && !wanted.has(rec.b))) continue
    addHistory(get(rec.d, rec.b), rec, src, Boolean(q.withItems))
  }
  for (const o of src.orders) {
    if (!countsAsSale(o) || (wanted && !wanted.has(o.branchId))) continue
    const date = dubaiDate(Date.parse(o.createdAt))
    if (date < q.from || date > q.to) continue
    addOrder(get(date, o.branchId), o, src.vatRate, Boolean(q.withItems))
  }
  return [...map.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || a.branchId.localeCompare(b.branchId),
  )
}

/* ─── Derived amounts ───────────────────────────────────────────────────── */

export const exVat = (amount: number, rate: number) => (amount * 100) / (100 + rate)

/** After discounts and refunds, excl. VAT — includes service charge and delivery fees. */
export const netSalesOf = (f: Pick<DayFacts, 'total' | 'vat' | 'refunds' | 'refundsVat'>) =>
  f.total - f.vat - (f.refunds - f.refundsVat)

/** Food and beverage only (what menu items earned), excl. VAT, after discounts and refunds. */
export const fbNetOf = (f: DayFacts, rate: number) =>
  exVat(f.gross - f.discounts, rate) - (f.refunds - f.refundsVat)
