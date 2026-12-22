/**
 * Dashboard and reports aggregations. Everything is computed from the sales facts (orders +
 * summarised history), recipe costs (back office), payroll runs (HR) and expenses, so the
 * dashboard, the reports and the accounting module show the same numbers.
 */
import type {
  AnalyticsPeriod,
  CompareMode,
  DailySales,
  ForecastResponse,
  HourlyResponse,
  ItemPerformance,
  ItemsResponse,
  KpiResponse,
  LiveStatus,
  MixResponse,
  PrepTimeResponse,
  SalesKpis,
  TrendResponse,
} from '@/features/dashboard/schemas/analytics.schema'
import { AGGREGATORS, POS_ORDER_TYPES, STATIONS } from '@/features/orders/schemas/order.schema'
import { classifyMenuEngineering } from '@/features/reports/lib/menu-engineering'
import { itemFoodCost } from '../back-office/menu'
import { costContext } from '../back-office/stock'
import type { MockDb } from '../db'
import {
  addDays,
  collectFacts,
  type DayFacts,
  daysBetween,
  eachDay,
  exVat,
  type FactsSource,
  menuKeys,
  netSalesOf,
  r2,
  weekdayOf,
} from './facts'
import { getLedger } from './ledger'
import { labourByDay } from './payroll'

export interface AnalyticsQuery {
  from: string
  to: string
  /** null = every branch */
  branchIds: string[] | null
  compare: CompareMode
}

const pct = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 10_000) / 100 : null

export function period(from: string, to: string): AnalyticsPeriod {
  return { from, to, days: daysBetween(from, to) }
}

export function comparePeriod(from: string, to: string, mode: CompareMode): AnalyticsPeriod | null {
  if (mode === 'none') return null
  if (mode === 'lastYear') return period(addDays(from, -364), addDays(to, -364))
  const days = daysBetween(from, to)
  return period(addDays(from, -days), addDays(from, -1))
}

export const factsSource = (db: MockDb): FactsSource => ({
  orders: db.orders,
  history: db.fin.history,
  hours: db.fin.hours,
  items: db.menu.items,
  bo: db.bo,
  vatRate: db.profile.vatPercent,
})

/** Recipe cost per menu key (item or item:size). */
export function unitCosts(db: MockDb) {
  const ctx = costContext(db.bo)
  const costs = new Map<string, number>()
  for (const k of menuKeys(db.menu.items))
    costs.set(k.key, itemFoodCost(db.bo, ctx, k.item.id, k.sizeId))
  return costs
}

const sum = <T>(xs: readonly T[], pick: (x: T) => number) => xs.reduce((s, x) => s + pick(x), 0)

/* ─── Labour (payroll runs from HR, prorated per day) ───────────────────── */

/* ─── KPIs ──────────────────────────────────────────────────────────────── */

function kpisFor(
  db: MockDb,
  facts: DayFacts[],
  q: { from: string; to: string; branchIds: string[] | null },
  costs: Map<string, number>,
): SalesKpis {
  const rate = db.profile.vatPercent
  const netSales = sum(facts, netSalesOf)
  const orders = sum(facts, (f) => f.orders)
  let foodCost = 0
  for (const f of facts)
    for (const [key, item] of f.items) foodCost += item.qty * (costs.get(key) ?? 0)
  const inRange = (date: string, branchId: string) =>
    date >= q.from && date <= q.to && (!q.branchIds || q.branchIds.includes(branchId))
  const fin = db.fin
  let opex = 0
  let salariesExpense = 0
  for (const e of fin.expenses) {
    if (!inRange(e.date, e.branchId)) continue
    if (e.category === 'salaries') salariesExpense += e.amount
    else if (e.category !== 'supplies') opex += e.amount
  }
  // Platform commissions and payment fees are operating costs of the sales in the period
  for (const f of facts) {
    for (const a of AGGREGATORS) opex += f.aggregators[a].total * fin.commission[a]
    opex += (f.payments.card + f.tips) * fin.fees.card + f.payments.online * fin.fees.online
  }
  const labour = labourByDay(db, q.from, q.to, q.branchIds)
  const labourCost = labour ? sum([...labour.days.values()], (v) => v) + salariesExpense : null
  const grossProfit = netSales - foodCost
  return {
    netSales: r2(netSales),
    grossSales: r2(sum(facts, (f) => f.gross)),
    discounts: r2(sum(facts, (f) => f.discounts)),
    refunds: r2(sum(facts, (f) => f.refunds)),
    vat: r2(sum(facts, (f) => f.vat - f.refundsVat)),
    tips: r2(sum(facts, (f) => f.tips)),
    serviceCharge: r2(sum(facts, (f) => exVat(f.serviceCharge, rate))),
    deliveryFees: r2(sum(facts, (f) => exVat(f.deliveryFees, rate))),
    orders: Math.round(orders),
    averageTicket: orders ? r2(netSales / orders) : 0,
    guests: Math.round(sum(facts, (f) => f.guests)),
    voids: r2(sum(facts, (f) => f.voids)),
    foodCost: r2(foodCost),
    foodCostPct: pct(foodCost, netSales),
    labourCost: labourCost === null ? null : r2(labourCost),
    labourCostPct: labourCost === null ? null : pct(labourCost, netSales),
    operatingExpenses: r2(opex),
    grossProfit: r2(grossProfit),
    netProfit: labourCost === null ? null : r2(grossProfit - labourCost - opex),
  }
}

export function liveStatus(db: MockDb, branchIds: string[] | null): LiveStatus {
  const inScope = (b: string) => !branchIds || branchIds.includes(b)
  const open = db.orders.filter(
    (o) => inScope(o.branchId) && o.status !== 'paid' && o.status !== 'cancelled',
  )
  const seated = open.filter((o) => o.type === 'dine_in' && o.tableId)
  return {
    at: new Date().toISOString(),
    openTables: new Set(seated.map((o) => o.tableId)).size,
    totalTables: db.shop.tables.filter((t) => inScope(t.branchId)).length,
    guestsSeated: sum(seated, (o) => o.guests || 0),
    activeOrders: open.length,
    pendingDeliveries: db.orders.filter(
      (o) =>
        inScope(o.branchId) &&
        o.status !== 'cancelled' &&
        o.delivery &&
        o.delivery.status !== 'delivered',
    ).length,
    kitchenQueue: sum(
      open,
      (o) =>
        o.items.filter((i) => i.kitchenStatus === 'new' || i.kitchenStatus === 'preparing').length,
    ),
  }
}

export function kpis(db: MockDb, q: AnalyticsQuery): KpiResponse {
  const src = factsSource(db)
  const costs = unitCosts(db)
  const cur = collectFacts(src, { ...q, withItems: true })
  const cmp = comparePeriod(q.from, q.to, q.compare)
  const labourInfo = labourByDay(db, q.from, q.to, q.branchIds)
  return {
    period: period(q.from, q.to),
    comparePeriod: cmp,
    current: kpisFor(db, cur, q, costs),
    comparison: cmp
      ? kpisFor(
          db,
          collectFacts(src, {
            from: cmp.from,
            to: cmp.to,
            branchIds: q.branchIds,
            withItems: true,
          }),
          { ...cmp, branchIds: q.branchIds },
          costs,
        )
      : null,
    live: liveStatus(db, q.branchIds),
    sources: {
      labour: labourInfo !== null,
      labourEstimated: labourInfo?.estimated ?? false,
      expenses: db.fin.expenses.length > 0,
      foodCost: db.bo.recipes.length > 0,
    },
  }
}

/* ─── Trend, hourly, mix ────────────────────────────────────────────────── */

function byDate(facts: DayFacts[]) {
  const map = new Map<string, { net: number; orders: number; guests: number }>()
  for (const f of facts) {
    const cur = map.get(f.date) ?? { net: 0, orders: 0, guests: 0 }
    cur.net += netSalesOf(f)
    cur.orders += f.orders
    cur.guests += f.guests
    map.set(f.date, cur)
  }
  return map
}

export function trend(db: MockDb, q: AnalyticsQuery): TrendResponse {
  const src = factsSource(db)
  const cmp = comparePeriod(q.from, q.to, q.compare)
  const cur = byDate(collectFacts(src, q))
  const prev = cmp
    ? byDate(collectFacts(src, { from: cmp.from, to: cmp.to, branchIds: q.branchIds }))
    : null
  return {
    period: period(q.from, q.to),
    comparePeriod: cmp,
    points: eachDay(q.from, q.to).map((date, i) => {
      const c = cur.get(date)
      const compareDate = cmp ? addDays(cmp.from, i) : null
      const p = compareDate && compareDate <= cmp!.to ? prev?.get(compareDate) : undefined
      return {
        date,
        netSales: r2(c?.net ?? 0),
        orders: Math.round(c?.orders ?? 0),
        guests: Math.round(c?.guests ?? 0),
        compareDate,
        compareNetSales: compareDate ? r2(p?.net ?? 0) : null,
        compareOrders: compareDate ? Math.round(p?.orders ?? 0) : null,
      }
    }),
  }
}

/** Net sales per hour of each fact (its total spread by the hour curve). */
function hourly(facts: DayFacts[]) {
  const net = new Array<number>(24).fill(0)
  const orders = new Array<number>(24).fill(0)
  const heat = new Map<string, { net: number; orders: number }>()
  for (const f of facts) {
    const ratio = f.total > 0 ? netSalesOf(f) / f.total : 0
    const wd = weekdayOf(f.date)
    f.hours.forEach((v, h) => {
      net[h]! += v * ratio
      orders[h]! += f.hourOrders[h]!
      const key = `${wd}|${h}`
      const cur = heat.get(key) ?? { net: 0, orders: 0 }
      cur.net += v * ratio
      cur.orders += f.hourOrders[h]!
      heat.set(key, cur)
    })
  }
  return { net, orders, heat }
}

export function hourlySales(db: MockDb, q: AnalyticsQuery): HourlyResponse {
  const src = factsSource(db)
  const cur = hourly(collectFacts(src, q))
  const cmp = comparePeriod(q.from, q.to, q.compare)
  const prev = cmp
    ? hourly(collectFacts(src, { from: cmp.from, to: cmp.to, branchIds: q.branchIds }))
    : null
  const weekdays = new Array<number>(7).fill(0)
  for (const d of eachDay(q.from, q.to)) weekdays[weekdayOf(d)]! += 1
  const heatmap: HourlyResponse['heatmap'] = []
  for (let wd = 0; wd < 7; wd++)
    for (let h = 0; h < 24; h++) {
      const v = cur.heat.get(`${wd}|${h}`)
      heatmap.push({
        weekday: wd,
        hour: h,
        netSales: r2(v?.net ?? 0),
        orders: Math.round(v?.orders ?? 0),
      })
    }
  return {
    period: period(q.from, q.to),
    byHour: cur.net.map((v, hour) => ({
      hour,
      netSales: r2(v),
      orders: Math.round(cur.orders[hour]!),
      compareNetSales: prev ? r2(prev.net[hour]!) : null,
    })),
    heatmap,
    weekdays,
  }
}

export function salesMix(db: MockDb, q: AnalyticsQuery): MixResponse {
  const rate = db.profile.vatPercent
  const facts = collectFacts(factsSource(db), { ...q, withItems: true })
  const costs = unitCosts(db)
  const ratioOf = (f: DayFacts) => (f.total > 0 ? netSalesOf(f) / f.total : 0)
  const channels = POS_ORDER_TYPES.map((type) => ({
    type,
    orders: Math.round(sum(facts, (f) => f.channels[type].orders)),
    netSales: r2(sum(facts, (f) => f.channels[type].total * ratioOf(f))),
    share: 0,
  }))
  const aggregators = AGGREGATORS.map((aggregator) => ({
    aggregator,
    orders: Math.round(sum(facts, (f) => f.aggregators[aggregator].orders)),
    netSales: r2(sum(facts, (f) => f.aggregators[aggregator].total * ratioOf(f))),
    share: 0,
  }))
  const payments = (['cash', 'card', 'online', 'aggregator'] as const).map((method) => ({
    method,
    amount: r2(sum(facts, (f) => f.payments[method])),
    share: 0,
  }))
  const itemByKey = new Map(menuKeys(db.menu.items).map((k) => [k.key, k.item]))
  const cats = new Map<string, { qty: number; net: number; cost: number }>()
  for (const f of facts) {
    const discount = f.gross > 0 ? 1 - f.discounts / f.gross : 1
    for (const [key, it] of f.items) {
      const item = itemByKey.get(key)
      if (!item) continue
      const cur = cats.get(item.categoryId) ?? { qty: 0, net: 0, cost: 0 }
      cur.qty += it.qty
      cur.net += exVat(it.gross, rate) * discount
      cur.cost += it.qty * (costs.get(key) ?? 0)
      cats.set(item.categoryId, cur)
    }
  }
  const share = <T extends { share: number }>(rows: T[], pick: (r: T) => number) => {
    const total = sum(rows, pick)
    for (const r of rows) r.share = total > 0 ? Math.round((pick(r) / total) * 10_000) / 100 : 0
    return rows
  }
  const categories = db.menu.categories
    .map((c) => {
      const v = cats.get(c.id)
      return {
        categoryId: c.id,
        nameEn: c.nameEn,
        nameAr: c.nameAr,
        qty: Math.round(v?.qty ?? 0),
        netSales: r2(v?.net ?? 0),
        foodCost: r2(v?.cost ?? 0),
        share: 0,
      }
    })
    .filter((c) => c.qty > 0)
  return {
    period: period(q.from, q.to),
    channels: share(channels, (r) => r.netSales),
    aggregators: share(aggregators, (r) => r.netSales),
    payments: share(payments, (r) => r.amount),
    categories: share(categories, (r) => r.netSales).sort((a, b) => b.netSales - a.netSales),
  }
}

/* ─── Items and menu engineering ────────────────────────────────────────── */

export function itemPerformance(db: MockDb, q: AnalyticsQuery): ItemsResponse {
  const rate = db.profile.vatPercent
  const facts = collectFacts(factsSource(db), { ...q, withItems: true })
  const costs = unitCosts(db)
  const keys = new Map(menuKeys(db.menu.items).map((k) => [k.key, k]))
  const totals = new Map<string, { qty: number; net: number }>()
  for (const f of facts) {
    const discount = f.gross > 0 ? 1 - f.discounts / f.gross : 1
    for (const [key, it] of f.items) {
      const cur = totals.get(key) ?? { qty: 0, net: 0 }
      cur.qty += it.qty
      cur.net += exVat(it.gross, rate) * discount
      totals.set(key, cur)
    }
  }
  const rows = [...totals]
    .filter(([key, v]) => keys.has(key) && v.qty > 0.05)
    .map(([key, v]) => {
      const k = keys.get(key)!
      const size = k.sizeId ? k.item.sizes.find((s) => s.id === k.sizeId) : undefined
      const unitCost = costs.get(key) ?? 0
      const unitPrice = v.net / v.qty
      return {
        key,
        itemId: k.item.id,
        sizeId: k.sizeId,
        nameEn: k.item.nameEn,
        nameAr: k.item.nameAr,
        sizeNameEn: size?.nameEn ?? null,
        sizeNameAr: size?.nameAr ?? null,
        categoryId: k.item.categoryId,
        qty: Math.round(v.qty),
        netSales: r2(v.net),
        foodCost: r2(unitCost * v.qty),
        unitPrice: r2(unitPrice),
        unitCost: r2(unitCost),
        unitMargin: r2(unitPrice - unitCost),
        margin: r2(v.net - unitCost * v.qty),
        marginPct: pct(v.net - unitCost * v.qty, v.net),
      }
    })
  const result = classifyMenuEngineering(rows)
  return {
    period: period(q.from, q.to),
    items: result.items
      .map(
        ({ highMargin: _m, highPopularity: _p, ...item }) =>
          ({ ...item, mixPct: Math.round(item.mixPct * 100) / 100 }) satisfies ItemPerformance,
      )
      .sort((a, b) => b.netSales - a.netSales),
    popularityThreshold: Math.round(result.popularityThreshold * 100) / 100,
    marginThreshold: r2(result.marginThreshold),
  }
}

/* ─── Kitchen prep time ─────────────────────────────────────────────────── */

export function prepTime(db: MockDb, q: AnalyticsQuery): PrepTimeResponse {
  const facts = collectFacts(factsSource(db), q)
  const avg = (s: number, c: number) => (c > 0 ? Math.round((s / c) * 10) / 10 : null)
  const items = sum(facts, (f) => f.prepCount)
  const days = new Map<string, { s: number; c: number }>()
  for (const f of facts) {
    const cur = days.get(f.date) ?? { s: 0, c: 0 }
    cur.s += f.prepSum
    cur.c += f.prepCount
    days.set(f.date, cur)
  }
  return {
    period: period(q.from, q.to),
    averageMinutes: avg(
      sum(facts, (f) => f.prepSum),
      items,
    ),
    items: Math.round(items),
    byStation: STATIONS.map((station) => {
      const s = sum(facts, (f) => f.stations[station].sum)
      const c = sum(facts, (f) => f.stations[station].count)
      return { station, averageMinutes: avg(s, c) ?? 0, items: c }
    }).filter((r) => r.items > 0),
    byHour: Array.from({ length: 24 }, (_, hour) => {
      const s = sum(facts, (f) => f.prepHours[hour]!.sum)
      const c = sum(facts, (f) => f.prepHours[hour]!.count)
      return { hour, averageMinutes: avg(s, c) ?? 0, items: c }
    }).filter((r) => r.items > 0),
    byDay: eachDay(q.from, q.to).map((date) => {
      const v = days.get(date)
      return { date, averageMinutes: v ? avg(v.s, v.c) : null }
    }),
  }
}

/* ─── Daily sales per branch and a simple forecast ──────────────────────── */

export function dailySales(db: MockDb, q: AnalyticsQuery): DailySales[] {
  return collectFacts(factsSource(db), q).map((f) => ({
    date: f.date,
    branchId: f.branchId,
    netSales: r2(netSalesOf(f)),
    orders: Math.round(f.orders),
    guests: Math.round(f.guests),
    grossSales: r2(f.gross),
    discounts: r2(f.discounts),
    refunds: r2(f.refunds),
    voids: r2(f.voids),
    vat: r2(f.vat - f.refundsVat),
    tips: r2(f.tips),
  }))
}

/** The next `days` days: the average of the same weekday over the previous four weeks. */
export function forecast(db: MockDb, branchIds: string[] | null, days = 7): ForecastResponse {
  const { today } = getLedger(db)
  const from = addDays(today, -28)
  const map = byDate(collectFacts(factsSource(db), { from, to: addDays(today, -1), branchIds }))
  return {
    branchId: branchIds?.length === 1 ? branchIds[0]! : null,
    days: Array.from({ length: days }, (_, i) => {
      const date = addDays(today, i)
      const past = [1, 2, 3, 4]
        .map((w) => map.get(addDays(date, -7 * w)))
        .filter((v) => v !== undefined)
      const n = past.length || 1
      return {
        date,
        weekday: weekdayOf(date),
        netSales: r2(sum(past, (p) => p!.net) / n),
        orders: Math.round(sum(past, (p) => p!.orders) / n),
        guests: Math.round(sum(past, (p) => p!.guests) / n),
      }
    }),
  }
}
