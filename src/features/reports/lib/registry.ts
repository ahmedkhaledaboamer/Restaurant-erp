/**
 * The reports center catalogue. Each report declares where its data comes from, how it becomes
 * table rows, its columns, chart and headline figures; the generic viewer does the rest (filters,
 * table, totals, CSV/Excel, print, saved views and schedules).
 */
import type { TFunction } from 'i18next'
import {
  BadgePercent,
  Banknote,
  BarChart3,
  Bike,
  Building2,
  CalendarCheck,
  ChefHat,
  Clock,
  CreditCard,
  FileSpreadsheet,
  Flame,
  Gauge,
  HandCoins,
  Landmark,
  LayoutGrid,
  type LucideIcon,
  PieChart,
  Receipt,
  ScatterChart,
  ShoppingCart,
  Star,
  Store,
  Timer,
  Trash2,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react'
import type { ChartDatum } from '@/components/back-office/charts'
import type { BoFormat } from '@/components/back-office/use-bo-format'
import {
  CHANNEL_COLORS,
  type DonutDatum,
  type HeatmapRow,
  MUTED_SERIES,
  PAYMENT_COLORS,
  type QuadrantPoint,
  seriesColor,
  type SeriesDef,
  type SeriesRow,
} from '@/features/dashboard/components/analytics-charts'
import { contiguousHours, heatmapGrid } from '@/features/dashboard/lib/dashboard'
import { EMIRATES } from '@/features/vat/schemas/vat.schema'
import type { PermissionCheck } from '@/hooks/use-permission'
import { opsApi } from '@/services/api'
import { analyticsApi } from '@/services/api/endpoints/analytics'
import { inventoryApi, purchasingApi, wasteApi } from '@/services/api/endpoints/back-office'
import { accountingApi, expensesApi, vatApi } from '@/services/api/endpoints/finance'
import { hrApi } from '@/services/api/endpoints/people'
import { peopleFeeds } from '../api/people-adapters'
import { REPORT_AREAS, type ReportArea } from '../schemas/report-search'
import {
  AGING_BUCKETS,
  agingBySupplier,
  daysBetweenIso,
  flattenStatement,
  percentOf,
  purchasesBySupplier,
  type ReportColumn,
  reservationStats,
  salesByBranch,
  salesByDay,
} from './report-engine'

/* ─── Types ─────────────────────────────────────────────────────────────── */

export { REPORT_AREAS, type ReportArea }

export type ValueFormat = 'money' | 'num' | 'int' | 'pct' | 'minutes' | 'hours' | 'rating'

export type ChartSpec =
  | {
      type: 'series'
      data: SeriesRow[]
      series: SeriesDef[]
      format: ValueFormat
      legend?: boolean
    }
  | { type: 'donut'; data: DonutDatum[]; format: ValueFormat }
  | { type: 'hbar'; data: ChartDatum[]; format: ValueFormat }
  | { type: 'heatmap'; rows: HeatmapRow[]; hours: number[]; format: ValueFormat }
  | { type: 'quadrant'; points: QuadrantPoint[]; xThreshold: number; yThreshold: number }

/** A headline figure above the chart; label: `rep.kpi.<key>` */
export interface KpiSpec {
  key: string
  value: number | null
  format: ValueFormat
}

export interface ReportParams {
  from: string
  to: string
  branchId: string | null
  /** Every branch the user can pick (for per-branch reports) */
  branchIds: string[]
  today: string
  signal?: AbortSignal
}

export interface ReportCtx {
  t: TFunction
  f: BoFormat
  branchName: (id: string | null) => string
  /** Short day label, e.g. "5 Dec" */
  day: (iso: string) => string
  /** 0 = Monday */
  weekday: (index: number) => string
}

export interface ReportDef<Data, Row> {
  id: string
  area: ReportArea
  icon: LucideIcon
  /** All of these are needed on top of reports.view */
  permission?: PermissionCheck
  /** 'range': from–to filter; 'none': a snapshot as of today */
  period?: 'range' | 'none'
  /** Offer the branch filter */
  branch?: boolean
  /** Rows keep their natural order (statements) */
  sortable?: boolean
  load: (p: ReportParams) => Promise<Data>
  rows: (data: Data, x: ReportCtx) => Row[]
  rowId: (row: Row) => string
  columns: (x: ReportCtx) => ReportColumn<Row>[]
  chart?: (data: Data, rows: Row[], x: ReportCtx) => ChartSpec | null
  kpis?: (data: Data, rows: Row[]) => KpiSpec[]
  defaultSort?: { id: string; desc: boolean }
  /** Clicking a row opens the shift's X/Z report */
  rowAction?: 'shiftReport'
  /** The source answers one branch at a time: "all branches" loads each of `branchIds` */
  perBranch?: boolean
}

export type AnyReport = ReportDef<unknown, unknown>

/** Keeps each report's own types while storing them in one list. */
const define = <Data, Row>(def: ReportDef<Data, Row>) => def as unknown as AnyReport

/* ─── Helpers ───────────────────────────────────────────────────────────── */

const analytics = (p: ReportParams) => ({
  from: p.from,
  to: p.to,
  branchId: p.branchId,
  compare: 'none' as const,
})
const sumOf = <T>(rows: T[], pick: (r: T) => number) => rows.reduce((s, r) => s + pick(r), 0)
const ratio = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) / 100 : 0)
const pad = (h: number) => `${String(h).padStart(2, '0')}:00`
const dubaiDay = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date(iso))
const top = <T>(rows: T[], n: number, pick: (r: T) => number) =>
  [...rows].sort((a, b) => pick(b) - pick(a)).slice(0, n)

const channelLabel = (t: TFunction, type: string) => t(`ops.type.${type}`)
const paymentLabel = (t: TFunction, method: string) =>
  method === 'aggregator' ? t('ops.type.aggregator') : t(`ops.method.${method}`)

/* ─── Sales ─────────────────────────────────────────────────────────────── */

interface Hourly {
  hour: number
  orders: number
  netSales: number
  averageTicket: number
  share: number | null
}

const sales: AnyReport[] = [
  define({
    id: 'daily-sales',
    area: 'sales',
    icon: TrendingUp,
    load: (p) => analyticsApi.daily(analytics(p), p.signal),
    rows: (data) => salesByDay(data),
    rowId: (r) => r.date,
    defaultSort: { id: 'date', desc: false },
    columns: () => [
      { key: 'date', kind: 'date', value: (r) => r.date },
      { key: 'orders', kind: 'int', value: (r) => r.orders, total: 'sum' },
      { key: 'guests', kind: 'int', value: (r) => r.guests, total: 'sum' },
      { key: 'grossSales', kind: 'money', value: (r) => r.grossSales, total: 'sum' },
      { key: 'discounts', kind: 'money', value: (r) => r.discounts, total: 'sum' },
      { key: 'netSales', kind: 'money', value: (r) => r.netSales, total: 'sum' },
      { key: 'vat', kind: 'money', value: (r) => r.vat, total: 'sum', hidden: true },
      { key: 'tips', kind: 'money', value: (r) => r.tips, total: 'sum', hidden: true },
      {
        key: 'averageTicket',
        kind: 'money',
        value: (r) => r.averageTicket,
        total: (rows) =>
          ratio(
            sumOf(rows, (r) => r.netSales),
            sumOf(rows, (r) => r.orders),
          ),
      },
    ],
    chart: (_d, rows, x) => ({
      type: 'series',
      format: 'money',
      legend: false,
      series: [
        { key: 'netSales', label: x.t('rep.col.netSales'), color: seriesColor(0), kind: 'area' },
      ],
      data: rows.map((r) => ({
        label: x.day(r.date),
        title: x.f.date(r.date),
        netSales: r.netSales,
      })),
    }),
    kpis: (_d, rows) => {
      const net = sumOf(rows, (r) => r.netSales)
      const orders = sumOf(rows, (r) => r.orders)
      return [
        { key: 'netSales', value: net, format: 'money' },
        { key: 'orders', value: orders, format: 'int' },
        { key: 'averageTicket', value: ratio(net, orders), format: 'money' },
        { key: 'guests', value: sumOf(rows, (r) => r.guests), format: 'int' },
      ]
    },
  }),

  define({
    id: 'sales-by-hour',
    area: 'sales',
    icon: Clock,
    load: (p) => analyticsApi.hourly(analytics(p), p.signal),
    rows: (data): Hourly[] => {
      const traded = contiguousHours(
        data.byHour,
        (h) => h.orders > 0 || h.netSales > 0,
        (hour) => ({ hour, orders: 0, netSales: 0, compareNetSales: null }),
      )
      const total = sumOf(traded, (h) => h.netSales)
      return traded.map((h) => ({
        hour: h.hour,
        orders: h.orders,
        netSales: h.netSales,
        averageTicket: ratio(h.netSales, h.orders),
        share: percentOf(h.netSales, total),
      }))
    },
    rowId: (r) => String(r.hour),
    defaultSort: { id: 'hour', desc: false },
    columns: () => [
      { key: 'hour', kind: 'text', value: (r) => pad(r.hour) },
      { key: 'orders', kind: 'int', value: (r) => r.orders, total: 'sum' },
      { key: 'netSales', kind: 'money', value: (r) => r.netSales, total: 'sum' },
      { key: 'averageTicket', kind: 'money', value: (r) => r.averageTicket },
      { key: 'share', kind: 'pct', value: (r) => r.share },
    ],
    chart: (_d, rows, x) => ({
      type: 'series',
      format: 'money',
      legend: false,
      series: [{ key: 'netSales', label: x.t('rep.col.netSales'), color: seriesColor(0) }],
      data: rows.map((r) => ({ label: pad(r.hour), netSales: r.netSales })),
    }),
  }),

  define({
    id: 'sales-heatmap',
    area: 'sales',
    icon: LayoutGrid,
    load: (p) => analyticsApi.hourly(analytics(p), p.signal),
    rows: (data) => {
      const grid = heatmapGrid(data.heatmap, data.weekdays)
      return grid.rows.map((r) => {
        const busiest = top(r.cells, 1, (c) => c.average)[0]
        return {
          weekday: r.weekday,
          days: data.weekdays[r.weekday] ?? 0,
          dailySales: Math.round(sumOf(r.cells, (c) => c.average) * 100) / 100,
          peakHour: busiest && busiest.average > 0 ? busiest.hour : null,
          peakSales: busiest?.average ?? 0,
        }
      })
    },
    rowId: (r) => String(r.weekday),
    defaultSort: { id: 'weekdayIndex', desc: false },
    columns: (x) => [
      { key: 'weekdayIndex', kind: 'int', value: (r) => r.weekday + 1, hidden: true },
      { key: 'weekday', kind: 'text', value: (r) => x.weekday(r.weekday) },
      { key: 'days', kind: 'int', value: (r) => r.days },
      { key: 'dailySales', kind: 'money', value: (r) => r.dailySales },
      { key: 'peakHour', kind: 'text', value: (r) => (r.peakHour === null ? '' : pad(r.peakHour)) },
      { key: 'peakSales', kind: 'money', value: (r) => r.peakSales },
    ],
    chart: (data, _rows, x) => {
      const grid = heatmapGrid(data.heatmap, data.weekdays)
      return {
        type: 'heatmap',
        format: 'money',
        hours: grid.hours,
        rows: grid.rows.map((r) => ({ label: x.weekday(r.weekday), cells: r.cells })),
      }
    },
  }),

  define({
    id: 'sales-by-channel',
    area: 'sales',
    icon: PieChart,
    load: (p) => analyticsApi.mix(analytics(p), p.signal),
    rows: (data) => data.channels.filter((c) => c.orders > 0 || c.netSales > 0),
    rowId: (r) => r.type,
    defaultSort: { id: 'netSales', desc: true },
    columns: (x) => [
      { key: 'channel', kind: 'text', value: (r) => channelLabel(x.t, r.type) },
      { key: 'orders', kind: 'int', value: (r) => r.orders, total: 'sum' },
      { key: 'netSales', kind: 'money', value: (r) => r.netSales, total: 'sum' },
      { key: 'averageTicket', kind: 'money', value: (r) => ratio(r.netSales, r.orders) },
      { key: 'share', kind: 'pct', value: (r) => r.share },
    ],
    chart: (_d, rows, x) => ({
      type: 'donut',
      format: 'money',
      data: rows.map((r) => ({
        key: r.type,
        label: channelLabel(x.t, r.type),
        value: r.netSales,
        color: CHANNEL_COLORS[r.type] ?? seriesColor(0),
      })),
    }),
  }),

  define({
    id: 'payments',
    area: 'sales',
    icon: CreditCard,
    load: (p) => analyticsApi.mix(analytics(p), p.signal),
    rows: (data) => data.payments.filter((m) => m.amount > 0),
    rowId: (r) => r.method,
    defaultSort: { id: 'amount', desc: true },
    columns: (x) => [
      { key: 'method', kind: 'text', value: (r) => paymentLabel(x.t, r.method) },
      { key: 'amount', kind: 'money', value: (r) => r.amount, total: 'sum' },
      { key: 'share', kind: 'pct', value: (r) => r.share },
    ],
    chart: (_d, rows, x) => ({
      type: 'donut',
      format: 'money',
      data: rows.map((r) => ({
        key: r.method,
        label: paymentLabel(x.t, r.method),
        value: r.amount,
        color: PAYMENT_COLORS[r.method] ?? seriesColor(2),
      })),
    }),
  }),

  define({
    id: 'sales-by-branch',
    area: 'sales',
    icon: Building2,
    branch: false,
    load: (p) => analyticsApi.daily({ ...analytics(p), branchId: null }, p.signal),
    rows: (data) => salesByBranch(data),
    rowId: (r) => r.branchId,
    defaultSort: { id: 'netSales', desc: true },
    columns: (x) => [
      { key: 'branch', kind: 'text', value: (r) => x.branchName(r.branchId) },
      { key: 'orders', kind: 'int', value: (r) => r.orders, total: 'sum' },
      { key: 'guests', kind: 'int', value: (r) => r.guests, total: 'sum' },
      { key: 'netSales', kind: 'money', value: (r) => r.netSales, total: 'sum' },
      {
        key: 'averageTicket',
        kind: 'money',
        value: (r) => r.averageTicket,
        total: (rows) =>
          ratio(
            sumOf(rows, (r) => r.netSales),
            sumOf(rows, (r) => r.orders),
          ),
      },
      { key: 'share', kind: 'pct', value: (r) => r.share },
      { key: 'discounts', kind: 'money', value: (r) => r.discounts, total: 'sum' },
      { key: 'refunds', kind: 'money', value: (r) => r.refunds, total: 'sum' },
      { key: 'voids', kind: 'money', value: (r) => r.voids, total: 'sum' },
    ],
    chart: (_d, rows, x) => ({
      type: 'hbar',
      format: 'money',
      data: rows.map((r) => ({
        key: r.branchId,
        label: x.branchName(r.branchId),
        value: r.netSales,
      })),
    }),
  }),

  define({
    id: 'discounts-voids',
    area: 'sales',
    icon: BadgePercent,
    load: (p) => analyticsApi.daily(analytics(p), p.signal),
    rows: (data) => salesByDay(data),
    rowId: (r) => r.date,
    defaultSort: { id: 'date', desc: false },
    columns: () => [
      { key: 'date', kind: 'date', value: (r) => r.date },
      { key: 'grossSales', kind: 'money', value: (r) => r.grossSales, total: 'sum' },
      { key: 'discounts', kind: 'money', value: (r) => r.discounts, total: 'sum' },
      {
        key: 'discountRate',
        kind: 'pct',
        value: (r) => r.discountRate,
        total: (rows) =>
          percentOf(
            sumOf(rows, (r) => r.discounts),
            sumOf(rows, (r) => r.grossSales),
          ),
      },
      { key: 'refunds', kind: 'money', value: (r) => r.refunds, total: 'sum' },
      { key: 'voids', kind: 'money', value: (r) => r.voids, total: 'sum' },
    ],
    chart: (_d, rows, x) => ({
      type: 'series',
      format: 'money',
      series: [
        { key: 'discounts', label: x.t('rep.col.discounts'), color: seriesColor(0), stack: 'a' },
        { key: 'refunds', label: x.t('rep.col.refunds'), color: seriesColor(2), stack: 'a' },
        { key: 'voids', label: x.t('rep.col.voids'), color: seriesColor(4), stack: 'a' },
      ],
      data: rows.map((r) => ({
        label: x.day(r.date),
        title: x.f.date(r.date),
        discounts: r.discounts,
        refunds: r.refunds,
        voids: r.voids,
      })),
    }),
    kpis: (_d, rows) => [
      { key: 'discounts', value: sumOf(rows, (r) => r.discounts), format: 'money' },
      {
        key: 'discountRate',
        value: percentOf(
          sumOf(rows, (r) => r.discounts),
          sumOf(rows, (r) => r.grossSales),
        ),
        format: 'pct',
      },
      { key: 'refunds', value: sumOf(rows, (r) => r.refunds), format: 'money' },
      { key: 'voids', value: sumOf(rows, (r) => r.voids), format: 'money' },
    ],
  }),

  define({
    id: 'shift-history',
    area: 'sales',
    icon: Receipt,
    permission: 'pos.view',
    rowAction: 'shiftReport',
    perBranch: true,
    load: async (p) => {
      const ids = p.branchId ? [p.branchId] : p.branchIds
      const lists = await Promise.all(ids.map((b) => opsApi.shifts(b, p.signal)))
      return lists.flat().filter((s) => {
        const day = dubaiDay(s.openedAt)
        return day >= p.from && day <= p.to
      })
    },
    rows: (data) => data,
    rowId: (r) => r.id,
    defaultSort: { id: 'openedAt', desc: true },
    columns: (x) => [
      { key: 'shift', kind: 'text', value: (r) => r.number },
      { key: 'branch', kind: 'text', value: (r) => x.branchName(r.branchId) },
      { key: 'cashier', kind: 'text', value: (r) => r.cashier.name },
      { key: 'status', kind: 'text', value: (r) => x.t(`rep.shiftStatus.${r.status}`) },
      { key: 'openedAt', kind: 'dateTime', value: (r) => r.openedAt },
      { key: 'closedAt', kind: 'dateTime', value: (r) => r.closedAt },
      { key: 'orders', kind: 'int', value: (r) => r.summary.ordersCount, total: 'sum' },
      { key: 'collected', kind: 'money', value: (r) => r.summary.collected, total: 'sum' },
      {
        key: 'expectedCash',
        kind: 'money',
        value: (r) => r.expectedCash ?? r.summary.expectedCash,
      },
      { key: 'countedCash', kind: 'money', value: (r) => r.countedCash },
      { key: 'difference', kind: 'money', value: (r) => r.difference, total: 'sum' },
    ],
    chart: (_d, rows, x) =>
      rows.length
        ? {
            type: 'series',
            format: 'money',
            legend: false,
            series: [{ key: 'collected', label: x.t('rep.col.collected'), color: seriesColor(0) }],
            data: [...rows]
              .sort((a, b) => a.openedAt.localeCompare(b.openedAt))
              .map((r) => ({
                label: r.number,
                title: `${r.number} · ${r.cashier.name}`,
                collected: r.summary.collected,
              })),
          }
        : null,
    kpis: (_d, rows) => [
      { key: 'shifts', value: rows.length, format: 'int' },
      { key: 'collected', value: sumOf(rows, (r) => r.summary.collected), format: 'money' },
      { key: 'cashDifference', value: sumOf(rows, (r) => r.difference ?? 0), format: 'money' },
    ],
  }),

  define({
    id: 'aggregators',
    area: 'sales',
    icon: Bike,
    load: (p) => analyticsApi.mix(analytics(p), p.signal),
    rows: (data) => data.aggregators.filter((a) => a.orders > 0),
    rowId: (r) => r.aggregator,
    defaultSort: { id: 'netSales', desc: true },
    columns: (x) => [
      { key: 'aggregator', kind: 'text', value: (r) => x.t(`fin.aggregator.${r.aggregator}`) },
      { key: 'orders', kind: 'int', value: (r) => r.orders, total: 'sum' },
      { key: 'netSales', kind: 'money', value: (r) => r.netSales, total: 'sum' },
      { key: 'averageTicket', kind: 'money', value: (r) => ratio(r.netSales, r.orders) },
      { key: 'share', kind: 'pct', value: (r) => r.share },
    ],
    chart: (_d, rows, x) => ({
      type: 'hbar',
      format: 'money',
      data: rows.map((r) => ({
        key: r.aggregator,
        label: x.t(`fin.aggregator.${r.aggregator}`),
        value: r.netSales,
      })),
    }),
  }),
]

/* ─── Menu ──────────────────────────────────────────────────────────────── */

const itemName = (
  x: ReportCtx,
  i: { nameEn: string; nameAr: string; sizeNameEn: string | null; sizeNameAr: string | null },
) =>
  `${x.f.pick(i.nameEn, i.nameAr)}${i.sizeNameEn ? ` (${x.f.pick(i.sizeNameEn, i.sizeNameAr ?? '')})` : ''}`

const menu: AnyReport[] = [
  define({
    id: 'item-performance',
    area: 'menu',
    icon: BarChart3,
    load: (p) => analyticsApi.items(analytics(p), p.signal),
    rows: (data) => data.items,
    rowId: (r) => r.key,
    defaultSort: { id: 'netSales', desc: true },
    columns: (x) => [
      { key: 'item', kind: 'text', value: (r) => itemName(x, r) },
      { key: 'qty', kind: 'int', value: (r) => r.qty, total: 'sum' },
      { key: 'netSales', kind: 'money', value: (r) => r.netSales, total: 'sum' },
      { key: 'mixPct', kind: 'pct', value: (r) => r.mixPct },
      { key: 'unitPrice', kind: 'money', value: (r) => r.unitPrice, hidden: true },
      { key: 'unitCost', kind: 'money', value: (r) => r.unitCost, hidden: true },
      { key: 'foodCost', kind: 'money', value: (r) => r.foodCost, total: 'sum' },
      { key: 'margin', kind: 'money', value: (r) => r.margin, total: 'sum' },
      {
        key: 'marginPct',
        kind: 'pct',
        value: (r) => r.marginPct,
        total: (rows) =>
          percentOf(
            sumOf(rows, (r) => r.margin),
            sumOf(rows, (r) => r.netSales),
          ),
      },
      { key: 'class', kind: 'text', value: (r) => x.t(`rep.menuClass.${r.class}`) },
    ],
    chart: (_d, rows, x) => ({
      type: 'hbar',
      format: 'money',
      data: top(rows, 12, (r) => r.netSales).map((r) => ({
        key: r.key,
        label: itemName(x, r),
        value: r.netSales,
      })),
    }),
    kpis: (_d, rows) => {
      const net = sumOf(rows, (r) => r.netSales)
      return [
        { key: 'itemsSold', value: sumOf(rows, (r) => r.qty), format: 'int' },
        { key: 'netSales', value: net, format: 'money' },
        { key: 'foodCost', value: sumOf(rows, (r) => r.foodCost), format: 'money' },
        {
          key: 'marginPct',
          value: percentOf(
            sumOf(rows, (r) => r.margin),
            net,
          ),
          format: 'pct',
        },
      ]
    },
  }),

  define({
    id: 'category-mix',
    area: 'menu',
    icon: PieChart,
    load: (p) => analyticsApi.mix(analytics(p), p.signal),
    rows: (data) => data.categories,
    rowId: (r) => r.categoryId,
    defaultSort: { id: 'netSales', desc: true },
    columns: (x) => [
      { key: 'category', kind: 'text', value: (r) => x.f.pick(r.nameEn, r.nameAr) },
      { key: 'qty', kind: 'int', value: (r) => r.qty, total: 'sum' },
      { key: 'netSales', kind: 'money', value: (r) => r.netSales, total: 'sum' },
      { key: 'share', kind: 'pct', value: (r) => r.share },
      { key: 'foodCost', kind: 'money', value: (r) => r.foodCost, total: 'sum' },
      {
        key: 'foodCostPct',
        kind: 'pct',
        value: (r) => percentOf(r.foodCost, r.netSales),
        total: (rows) =>
          percentOf(
            sumOf(rows, (r) => r.foodCost),
            sumOf(rows, (r) => r.netSales),
          ),
      },
    ],
    chart: (_d, rows, x) => ({
      type: 'donut',
      format: 'money',
      data: top(rows, 8, (r) => r.netSales).map((r, i) => ({
        key: r.categoryId,
        label: x.f.pick(r.nameEn, r.nameAr),
        value: r.netSales,
        color: seriesColor(i),
      })),
    }),
  }),

  define({
    id: 'menu-engineering',
    area: 'menu',
    icon: ScatterChart,
    load: (p) => analyticsApi.items(analytics(p), p.signal),
    rows: (data) => data.items,
    rowId: (r) => r.key,
    defaultSort: { id: 'margin', desc: true },
    columns: (x) => [
      { key: 'item', kind: 'text', value: (r) => itemName(x, r) },
      { key: 'class', kind: 'text', value: (r) => x.t(`rep.menuClass.${r.class}`) },
      { key: 'qty', kind: 'int', value: (r) => r.qty, total: 'sum' },
      { key: 'mixPct', kind: 'pct', value: (r) => r.mixPct },
      { key: 'unitMargin', kind: 'money', value: (r) => r.unitMargin },
      { key: 'margin', kind: 'money', value: (r) => r.margin, total: 'sum' },
      { key: 'netSales', kind: 'money', value: (r) => r.netSales, total: 'sum' },
    ],
    chart: (data, rows, x) => ({
      type: 'quadrant',
      xThreshold: data.popularityThreshold,
      yThreshold: data.marginThreshold,
      points: rows.map((r) => ({
        key: r.key,
        label: itemName(x, r),
        x: r.mixPct,
        y: r.unitMargin,
        group: r.class,
      })),
    }),
    kpis: (data, rows) => [
      { key: 'stars', value: rows.filter((r) => r.class === 'star').length, format: 'int' },
      { key: 'dogs', value: rows.filter((r) => r.class === 'dog').length, format: 'int' },
      { key: 'popularityThreshold', value: data.popularityThreshold, format: 'pct' },
      { key: 'marginThreshold', value: data.marginThreshold, format: 'money' },
    ],
  }),
]

/* ─── Kitchen ───────────────────────────────────────────────────────────── */

const kitchen: AnyReport[] = [
  define({
    id: 'prep-time',
    area: 'kitchen',
    icon: Timer,
    load: (p) => analyticsApi.prepTime(analytics(p), p.signal),
    rows: (data) => data.byStation,
    rowId: (r) => r.station,
    defaultSort: { id: 'averageMinutes', desc: true },
    columns: (x) => [
      { key: 'station', kind: 'text', value: (r) => x.t(`kds.station.${r.station}`) },
      { key: 'items', kind: 'int', value: (r) => r.items, total: 'sum' },
      {
        key: 'averageMinutes',
        kind: 'minutes',
        value: (r) => r.averageMinutes,
        total: (rows) =>
          ratio(
            sumOf(rows, (r) => r.averageMinutes * r.items),
            sumOf(rows, (r) => r.items),
          ),
      },
    ],
    chart: (data, _rows, x) => ({
      type: 'series',
      format: 'minutes',
      legend: false,
      series: [
        {
          key: 'minutes',
          label: x.t('rep.col.averageMinutes'),
          color: seriesColor(2),
          kind: 'line',
        },
      ],
      data: data.byDay
        .filter((d) => d.averageMinutes !== null)
        .map((d) => ({ label: x.day(d.date), title: x.f.date(d.date), minutes: d.averageMinutes })),
    }),
    kpis: (data) => [
      { key: 'averageMinutes', value: data.averageMinutes, format: 'minutes' },
      { key: 'itemsPrepared', value: data.items, format: 'int' },
      ...data.byStation.map((s) => ({
        key: `station.${s.station}`,
        value: s.averageMinutes,
        format: 'minutes' as const,
      })),
    ],
  }),
]

/* ─── Inventory & purchasing ────────────────────────────────────────────── */

const invoicesAll = (p: ReportParams, range: boolean) =>
  purchasingApi
    .invoices(
      {
        page: 1,
        pageSize: 10_000,
        filters: range ? { date: { from: p.from, to: p.to } } : undefined,
      },
      p.signal,
    )
    .then((r) => r.data)

const inventory: AnyReport[] = [
  define({
    id: 'stock-usage',
    area: 'inventory',
    icon: Gauge,
    permission: 'inventory.view',
    branch: false,
    load: (p) => inventoryApi.usage(p.from, p.to),
    rows: (data) => data.rows,
    rowId: (r) => r.ingredientId,
    defaultSort: { id: 'varianceValue', desc: false },
    columns: (x) => [
      { key: 'ingredient', kind: 'text', value: (r) => x.f.pick(r.nameEn, r.nameAr) },
      { key: 'unit', kind: 'text', value: (r) => x.f.unit(r.baseUnit) },
      { key: 'opening', kind: 'num', value: (r) => r.opening, hidden: true },
      { key: 'purchases', kind: 'num', value: (r) => r.purchases },
      { key: 'waste', kind: 'num', value: (r) => r.waste },
      { key: 'closing', kind: 'num', value: (r) => r.closing, hidden: true },
      { key: 'theoretical', kind: 'num', value: (r) => r.theoretical },
      { key: 'actual', kind: 'num', value: (r) => r.actual },
      { key: 'variance', kind: 'num', value: (r) => r.variance },
      { key: 'varianceValue', kind: 'money', value: (r) => r.varianceValue, total: 'sum' },
      { key: 'variancePct', kind: 'pct', value: (r) => r.variancePct },
    ],
    chart: (_d, rows, x) => ({
      type: 'hbar',
      format: 'money',
      data: top(rows, 12, (r) => Math.abs(r.varianceValue))
        .filter((r) => r.varianceValue !== 0)
        .map((r) => ({
          key: r.ingredientId,
          label: x.f.pick(r.nameEn, r.nameAr),
          value: r.varianceValue,
        })),
    }),
    kpis: (data) => [
      { key: 'theoreticalValue', value: data.totals.theoreticalValue, format: 'money' },
      { key: 'actualValue', value: data.totals.actualValue, format: 'money' },
      { key: 'varianceValue', value: data.totals.varianceValue, format: 'money' },
    ],
  }),

  define({
    id: 'waste',
    area: 'inventory',
    icon: Trash2,
    permission: 'inventory.view',
    branch: false,
    load: (p) => wasteApi.report(p.from, p.to),
    rows: (data) =>
      data.byIngredient.map((i) => ({ ...i, share: percentOf(i.cost, data.totalCost) })),
    rowId: (r) => r.id,
    defaultSort: { id: 'cost', desc: true },
    columns: (x) => [
      { key: 'ingredient', kind: 'text', value: (r) => x.f.pick(r.nameEn, r.nameAr) },
      { key: 'cost', kind: 'money', value: (r) => r.cost, total: 'sum' },
      { key: 'share', kind: 'pct', value: (r) => r.share },
    ],
    chart: (data, _rows, x) => ({
      type: 'donut',
      format: 'money',
      data: data.byReason
        .filter((r) => r.cost > 0)
        .sort((a, b) => b.cost - a.cost)
        .map((r, i) => ({
          key: r.reason,
          label: x.t(`bo.reasons.${r.reason}`),
          value: r.cost,
          color: seriesColor(i),
        })),
    }),
    kpis: (data) => [
      { key: 'wasteCost', value: data.totalCost, format: 'money' },
      { key: 'wasteEntries', value: data.entries, format: 'int' },
    ],
  }),

  define({
    id: 'purchases-by-supplier',
    area: 'inventory',
    icon: ShoppingCart,
    permission: 'purchasing.view',
    branch: false,
    load: (p) => invoicesAll(p, true),
    rows: (data) => purchasesBySupplier(data),
    rowId: (r) => r.supplierId,
    defaultSort: { id: 'subtotal', desc: true },
    columns: (x) => [
      { key: 'supplier', kind: 'text', value: (r) => x.f.pick(r.supplierNameEn, r.supplierNameAr) },
      { key: 'invoices', kind: 'int', value: (r) => r.invoices, total: 'sum' },
      { key: 'subtotal', kind: 'money', value: (r) => r.subtotal, total: 'sum' },
      { key: 'vat', kind: 'money', value: (r) => r.vat, total: 'sum' },
      { key: 'total', kind: 'money', value: (r) => r.total, total: 'sum' },
      { key: 'paid', kind: 'money', value: (r) => r.paid, total: 'sum' },
      { key: 'balance', kind: 'money', value: (r) => r.balance, total: 'sum' },
      { key: 'share', kind: 'pct', value: (r) => r.share },
    ],
    chart: (_d, rows, x) => ({
      type: 'hbar',
      format: 'money',
      data: top(rows, 12, (r) => r.subtotal).map((r) => ({
        key: r.supplierId,
        label: x.f.pick(r.supplierNameEn, r.supplierNameAr),
        value: r.subtotal,
      })),
    }),
  }),

  define({
    id: 'payables-aging',
    area: 'inventory',
    icon: Truck,
    permission: 'purchasing.view',
    period: 'none',
    branch: false,
    load: (p) => invoicesAll(p, false).then((rows) => ({ rows, today: p.today })),
    rows: (data) => agingBySupplier(data.rows, data.today),
    rowId: (r) => r.supplierId,
    defaultSort: { id: 'total', desc: true },
    columns: (x) => [
      { key: 'supplier', kind: 'text', value: (r) => x.f.pick(r.supplierNameEn, r.supplierNameAr) },
      { key: 'invoices', kind: 'int', value: (r) => r.invoices, total: 'sum' },
      ...AGING_BUCKETS.map((b): ReportColumn<ReturnType<typeof agingBySupplier>[number]> => ({
        key: `aging.${b}`,
        kind: 'money',
        value: (r) => r[b],
        total: 'sum',
      })),
      { key: 'total', kind: 'money', value: (r) => r.total, total: 'sum' },
    ],
    chart: (_d, rows, x) => ({
      type: 'series',
      format: 'money',
      series: AGING_BUCKETS.map((b, i) => ({
        key: b,
        label: x.t(`rep.col.aging.${b}`),
        color: seriesColor(i),
        stack: 'aging',
      })),
      data: top(rows, 10, (r) => r.total).map((r) => ({
        label: x.f.pick(r.supplierNameEn, r.supplierNameAr),
        ...Object.fromEntries(AGING_BUCKETS.map((b) => [b, r[b]])),
      })),
    }),
    kpis: (_d, rows) => {
      const total = sumOf(rows, (r) => r.total)
      return [
        { key: 'payables', value: total, format: 'money' },
        { key: 'overdue', value: total - sumOf(rows, (r) => r.current), format: 'money' },
        { key: 'over90', value: sumOf(rows, (r) => r.d90plus), format: 'money' },
      ]
    },
  }),
]

/* ─── Finance ───────────────────────────────────────────────────────────── */

const finance: AnyReport[] = [
  define({
    id: 'pnl',
    area: 'finance',
    icon: Landmark,
    sortable: false,
    load: (p) =>
      accountingApi.pnl(
        { from: p.from, to: p.to, branchId: p.branchId, compare: 'previous' },
        p.signal,
      ),
    rows: (data, x) => {
      const total = (
        key: string,
        label: string,
        v: { amount: number; compare: number | null },
      ) => ({
        key,
        depth: 0,
        code: null,
        nameEn: label,
        nameAr: label,
        isGroup: true,
        amount: v.amount,
        compare: v.compare,
        change:
          v.compare === null || Math.abs(v.compare) < 1
            ? null
            : Math.round(((v.amount - v.compare) / Math.abs(v.compare)) * 1000) / 10,
      })
      return [
        ...flattenStatement([data.revenue, data.costOfSales]),
        total('grossProfit', x.t('rep.kpi.grossProfit'), data.grossProfit),
        ...flattenStatement([data.expenses]),
        total('netProfit', x.t('rep.kpi.netProfit'), data.netProfit),
      ]
    },
    rowId: (r) => r.key,
    columns: (x) => [
      {
        key: 'line',
        kind: 'text',
        value: (r) =>
          `${'\u2003'.repeat(r.depth)}${r.code ? `${r.code} · ` : ''}${x.f.pick(r.nameEn, r.nameAr)}`,
      },
      { key: 'amount', kind: 'money', value: (r) => r.amount },
      { key: 'previous', kind: 'money', value: (r) => r.compare },
      { key: 'change', kind: 'pct', value: (r) => r.change },
    ],
    chart: (data, _rows, x) => ({
      type: 'series',
      format: 'money',
      series: [
        { key: 'amount', label: x.t('rep.col.amount'), color: seriesColor(0) },
        { key: 'previous', label: x.t('rep.col.previous'), color: MUTED_SERIES },
      ],
      data: [
        ['revenue', data.revenue],
        ['costOfSales', data.costOfSales],
        ['grossProfit', data.grossProfit],
        ['expenses', data.expenses],
        ['netProfit', data.netProfit],
      ].map(([key, v]) => {
        const line = v as { amount: number; compare: number | null }
        return {
          label: x.t(`rep.pnl.${key as string}`),
          amount: line.amount,
          previous: line.compare,
        }
      }),
    }),
    kpis: (data) => [
      { key: 'revenue', value: data.revenue.amount, format: 'money' },
      { key: 'grossProfit', value: data.grossProfit.amount, format: 'money' },
      { key: 'netProfit', value: data.netProfit.amount, format: 'money' },
      {
        key: 'netMargin',
        value: percentOf(data.netProfit.amount, data.revenue.amount),
        format: 'pct',
      },
    ],
  }),

  define({
    id: 'expenses',
    area: 'finance',
    icon: Wallet,
    permission: 'expenses.view',
    load: (p) => expensesApi.summary({ from: p.from, to: p.to, branchId: p.branchId }, p.signal),
    rows: (data) => data.byCategory,
    rowId: (r) => r.category,
    defaultSort: { id: 'amount', desc: true },
    columns: (x) => [
      { key: 'category', kind: 'text', value: (r) => x.t(`fin.expenseCategory.${r.category}`) },
      { key: 'count', kind: 'int', value: (r) => r.count, total: 'sum' },
      { key: 'amount', kind: 'money', value: (r) => r.amount, total: 'sum' },
      { key: 'share', kind: 'pct', value: (r) => r.share },
    ],
    chart: (_d, rows, x) => ({
      type: 'donut',
      format: 'money',
      data: top(rows, 8, (r) => r.amount).map((r, i) => ({
        key: r.category,
        label: x.t(`fin.expenseCategory.${r.category}`),
        value: r.amount,
        color: seriesColor(i),
      })),
    }),
    kpis: (data) => [
      { key: 'expensesNet', value: data.amount, format: 'money' },
      { key: 'inputVat', value: data.vat, format: 'money' },
      { key: 'expensesTotal', value: data.total, format: 'money' },
      { key: 'entries', value: data.count, format: 'int' },
    ],
  }),

  define({
    id: 'vat-return',
    area: 'finance',
    icon: FileSpreadsheet,
    permission: 'accounting.view',
    branch: false,
    sortable: false,
    load: (p) => vatApi.summary({ from: p.from, to: p.to }, p.signal),
    rows: (data) => data.boxes,
    rowId: (r) => r.key,
    columns: (x) => [
      { key: 'box', kind: 'text', value: (r) => r.box },
      {
        key: 'description',
        kind: 'text',
        value: (r) =>
          (EMIRATES as readonly string[]).includes(r.key)
            ? x.t('fin.vat.boxes.standardRated', { emirate: x.t(`fin.vat.emirates.${r.key}`) })
            : x.t(`fin.vat.boxes.${r.key}`),
      },
      { key: 'base', kind: 'money', value: (r) => r.base },
      { key: 'vat', kind: 'money', value: (r) => r.vat },
    ],
    chart: (data, _rows, x) => ({
      type: 'series',
      format: 'money',
      series: [
        { key: 'outputVat', label: x.t('rep.kpi.outputVat'), color: seriesColor(0) },
        { key: 'inputVat', label: x.t('rep.kpi.inputVat'), color: seriesColor(2) },
      ],
      data: data.byMonth.map((m) => ({
        label: x.f.date(`${m.month}-01`).replace(/^\d+\s/, ''),
        outputVat: m.outputVat,
        inputVat: m.inputVat,
      })),
    }),
    kpis: (data) => [
      { key: 'outputVat', value: data.outputVat, format: 'money' },
      { key: 'inputVat', value: data.inputVat, format: 'money' },
      { key: 'netVat', value: data.netVat, format: 'money' },
    ],
  }),

  define({
    id: 'cash-deposits',
    area: 'finance',
    icon: Banknote,
    permission: 'accounting.view',
    period: 'none',
    load: (p) =>
      accountingApi.cashBank(p.branchId, p.signal).then((d) => ({ ...d, today: p.today })),
    rows: (data) =>
      data.undeposited.map((s) => ({
        ...s,
        ageDays: daysBetweenIso(dubaiDay(s.closedAt), data.today),
      })),
    rowId: (r) => r.shiftId,
    defaultSort: { id: 'closedAt', desc: false },
    columns: (x) => [
      { key: 'shift', kind: 'text', value: (r) => r.number },
      { key: 'branch', kind: 'text', value: (r) => x.branchName(r.branchId) },
      { key: 'cashier', kind: 'text', value: (r) => r.cashierName },
      { key: 'closedAt', kind: 'dateTime', value: (r) => r.closedAt },
      { key: 'ageDays', kind: 'int', value: (r) => r.ageDays },
      { key: 'amount', kind: 'money', value: (r) => r.amount, total: 'sum' },
    ],
    chart: (_d, rows, x) => {
      const by = new Map<string, number>()
      for (const r of rows) by.set(r.branchId, (by.get(r.branchId) ?? 0) + r.amount)
      return by.size
        ? {
            type: 'hbar',
            format: 'money',
            data: [...by].map(([id, value]) => ({ key: id, label: x.branchName(id), value })),
          }
        : null
    },
    kpis: (data, rows) => [
      { key: 'undeposited', value: sumOf(rows, (r) => r.amount), format: 'money' },
      { key: 'shifts', value: rows.length, format: 'int' },
      {
        key: 'cashOnHand',
        value: sumOf(
          data.accounts.filter((a) => a.cashKind === 'cash'),
          (a) => a.balance,
        ),
        format: 'money',
      },
    ],
  }),

  define({
    id: 'settlements',
    area: 'finance',
    icon: HandCoins,
    permission: 'accounting.view',
    load: async (p) =>
      (
        await accountingApi.settlements(
          {
            page: 1,
            pageSize: 10_000,
            filters: { branchId: p.branchId ? [p.branchId] : undefined },
          },
          p.signal,
        )
      ).data.filter((s) => s.to >= p.from && s.from <= p.to),
    rows: (data) => data,
    rowId: (r) => r.id,
    defaultSort: { id: 'week', desc: true },
    columns: (x) => [
      { key: 'aggregator', kind: 'text', value: (r) => x.t(`fin.aggregator.${r.aggregator}`) },
      { key: 'branch', kind: 'text', value: (r) => x.branchName(r.branchId) },
      { key: 'week', kind: 'date', value: (r) => r.from },
      { key: 'orders', kind: 'int', value: (r) => r.orders, total: 'sum' },
      { key: 'gross', kind: 'money', value: (r) => r.gross, total: 'sum' },
      { key: 'commission', kind: 'money', value: (r) => r.commission, total: 'sum' },
      { key: 'expected', kind: 'money', value: (r) => r.expected, total: 'sum' },
      { key: 'received', kind: 'money', value: (r) => r.received, total: 'sum' },
      { key: 'difference', kind: 'money', value: (r) => r.difference, total: 'sum' },
      { key: 'status', kind: 'text', value: (r) => x.t(`fin.settlement.${r.status}`) },
    ],
    chart: (_d, rows, x) => {
      const by = new Map<string, number>()
      for (const r of rows) by.set(r.aggregator, (by.get(r.aggregator) ?? 0) + r.commission)
      return by.size
        ? {
            type: 'hbar',
            format: 'money',
            data: [...by].map(([a, value]) => ({
              key: a,
              label: x.t(`fin.aggregator.${a}`),
              value: Math.round(value * 100) / 100,
            })),
          }
        : null
    },
    kpis: (_d, rows) => [
      { key: 'platformSales', value: sumOf(rows, (r) => r.gross), format: 'money' },
      { key: 'commission', value: sumOf(rows, (r) => r.commission), format: 'money' },
      {
        key: 'pendingPayouts',
        value: sumOf(
          rows.filter((r) => r.received === null),
          (r) => r.expected,
        ),
        format: 'money',
      },
    ],
  }),
]

/* ─── Staff (Phase 5A) ──────────────────────────────────────────────────── */

const staff: AnyReport[] = [
  define({
    id: 'labour',
    area: 'staff',
    icon: Users,
    perBranch: true,
    load: async (p) => {
      const ids = p.branchId ? [p.branchId] : p.branchIds
      const [labour, days] = await Promise.all([
        Promise.all(ids.map((b) => hrApi.labour({ from: p.from, to: p.to, branchId: b }))),
        analyticsApi.daily({ ...analytics(p), branchId: p.branchId }, p.signal),
      ])
      const sales = new Map<string, number>()
      for (const d of days) sales.set(d.branchId, (sales.get(d.branchId) ?? 0) + d.netSales)
      return labour.map((l, i) => ({ ...l, branchId: ids[i]!, netSales: sales.get(ids[i]!) ?? 0 }))
    },
    rows: (data) =>
      data.map((l) => ({
        branchId: l.branchId,
        scheduledHours: l.scheduledHours,
        scheduledCost: l.scheduledCost,
        forecastSales: l.forecastSales,
        plannedPct: l.labourPercent,
        netSales: Math.round(l.netSales * 100) / 100,
        actualPct: percentOf(l.scheduledCost, l.netSales),
        paidGross: l.paidGross,
      })),
    rowId: (r) => r.branchId,
    defaultSort: { id: 'scheduledCost', desc: true },
    columns: (x) => [
      { key: 'branch', kind: 'text', value: (r) => x.branchName(r.branchId) },
      { key: 'scheduledHours', kind: 'hours', value: (r) => r.scheduledHours, total: 'sum' },
      { key: 'scheduledCost', kind: 'money', value: (r) => r.scheduledCost, total: 'sum' },
      { key: 'forecastSales', kind: 'money', value: (r) => r.forecastSales, total: 'sum' },
      { key: 'plannedPct', kind: 'pct', value: (r) => r.plannedPct },
      { key: 'netSales', kind: 'money', value: (r) => r.netSales, total: 'sum' },
      {
        key: 'actualPct',
        kind: 'pct',
        value: (r) => r.actualPct,
        total: (rows) =>
          percentOf(
            sumOf(rows, (r) => r.scheduledCost),
            sumOf(rows, (r) => r.netSales),
          ),
      },
      { key: 'paidGross', kind: 'money', value: (r) => r.paidGross, total: 'sum' },
    ],
    chart: (_d, rows, x) => ({
      type: 'series',
      format: 'money',
      series: [
        { key: 'netSales', label: x.t('rep.col.netSales'), color: seriesColor(0) },
        { key: 'scheduledCost', label: x.t('rep.col.scheduledCost'), color: seriesColor(2) },
      ],
      data: rows.map((r) => ({
        label: x.branchName(r.branchId),
        netSales: r.netSales,
        scheduledCost: r.scheduledCost,
      })),
    }),
    kpis: (_d, rows) => {
      const cost = sumOf(rows, (r) => r.scheduledCost)
      const net = sumOf(rows, (r) => r.netSales)
      return [
        { key: 'scheduledCost', value: cost, format: 'money' },
        { key: 'scheduledHours', value: sumOf(rows, (r) => r.scheduledHours), format: 'hours' },
        { key: 'netSales', value: net, format: 'money' },
        { key: 'labourPct', value: percentOf(cost, net), format: 'pct' },
      ]
    },
  }),

  define({
    id: 'staff-performance',
    area: 'staff',
    icon: Star,
    load: (p) => peopleFeeds.staffPerformance({ from: p.from, to: p.to, branchId: p.branchId }),
    rows: (data) => data,
    rowId: (r) => r.userId,
    defaultSort: { id: 'sales', desc: true },
    columns: (x) => [
      { key: 'employee', kind: 'text', value: (r) => r.name },
      { key: 'role', kind: 'text', value: (r) => x.t(`hr.performance.roles.${r.role}`) },
      { key: 'orders', kind: 'int', value: (r) => r.orders, total: 'sum' },
      { key: 'sales', kind: 'money', value: (r) => r.sales, total: 'sum' },
      { key: 'averageTicket', kind: 'money', value: (r) => r.averageTicket },
      { key: 'guests', kind: 'int', value: (r) => r.guests, total: 'sum' },
      { key: 'voids', kind: 'int', value: (r) => r.voids, total: 'sum' },
      { key: 'voidAmount', kind: 'money', value: (r) => r.voidAmount, total: 'sum' },
      { key: 'tips', kind: 'money', value: (r) => r.tips, total: 'sum' },
      { key: 'rating', kind: 'rating', value: (r) => r.rating },
    ],
    chart: (_d, rows) => ({
      type: 'hbar',
      format: 'money',
      data: top(rows, 12, (r) => r.sales).map((r) => ({
        key: r.userId,
        label: r.name,
        value: r.sales,
      })),
    }),
  }),

  define({
    id: 'attendance',
    area: 'staff',
    icon: UserCheck,
    permission: 'attendance.view',
    load: (p) => peopleFeeds.attendance({ from: p.from, to: p.to, branchId: p.branchId }),
    rows: (data) => data,
    rowId: (r) => r.employeeId,
    defaultSort: { id: 'lateDays', desc: true },
    columns: (x) => [
      { key: 'employee', kind: 'text', value: (r) => r.employeeName },
      { key: 'department', kind: 'text', value: (r) => x.t(`hr.departments.${r.department}`) },
      { key: 'scheduledDays', kind: 'int', value: (r) => r.scheduledDays, total: 'sum' },
      { key: 'presentDays', kind: 'int', value: (r) => r.presentDays, total: 'sum' },
      { key: 'lateDays', kind: 'int', value: (r) => r.lateDays, total: 'sum' },
      { key: 'absentDays', kind: 'int', value: (r) => r.absentDays, total: 'sum' },
      { key: 'leaveDays', kind: 'int', value: (r) => r.leaveDays, total: 'sum' },
      { key: 'lateMinutes', kind: 'int', value: (r) => r.lateMinutes, total: 'sum' },
      { key: 'overtimeHours', kind: 'hours', value: (r) => r.overtimeHours, total: 'sum' },
      { key: 'workedHours', kind: 'hours', value: (r) => r.workedHours, total: 'sum' },
    ],
    chart: (_d, rows, x) => ({
      type: 'series',
      format: 'int',
      series: [
        { key: 'onTime', label: x.t('rep.col.onTime'), color: seriesColor(0), stack: 'd' },
        { key: 'late', label: x.t('rep.col.lateDays'), color: seriesColor(1), stack: 'd' },
        { key: 'absent', label: x.t('rep.col.absentDays'), color: seriesColor(4), stack: 'd' },
        { key: 'leave', label: x.t('rep.col.leaveDays'), color: seriesColor(3), stack: 'd' },
      ],
      data: top(rows, 15, (r) => r.lateDays + r.absentDays).map((r) => ({
        label: r.employeeName,
        onTime: Math.max(0, r.presentDays - r.lateDays),
        late: r.lateDays,
        absent: r.absentDays,
        leave: r.leaveDays,
      })),
    }),
    kpis: (_d, rows) => [
      {
        key: 'attendanceRate',
        value: percentOf(
          sumOf(rows, (r) => r.presentDays),
          sumOf(rows, (r) => r.scheduledDays),
        ),
        format: 'pct',
      },
      { key: 'lateDays', value: sumOf(rows, (r) => r.lateDays), format: 'int' },
      { key: 'absentDays', value: sumOf(rows, (r) => r.absentDays), format: 'int' },
      { key: 'overtimeHours', value: sumOf(rows, (r) => r.overtimeHours), format: 'hours' },
    ],
  }),

  define({
    id: 'payroll-summary',
    area: 'staff',
    icon: Wallet,
    permission: 'payroll.view',
    load: (p) => peopleFeeds.payrollRuns({ from: p.from, to: p.to, branchId: p.branchId }),
    rows: (data) => data,
    rowId: (r) => r.id,
    defaultSort: { id: 'period', desc: true },
    columns: (x) => [
      { key: 'run', kind: 'text', value: (r) => r.number },
      { key: 'period', kind: 'month', value: (r) => r.period },
      {
        key: 'branch',
        kind: 'text',
        value: (r) => (r.branchId ? x.branchName(r.branchId) : x.t('rep.allBranches')),
      },
      { key: 'status', kind: 'text', value: (r) => x.t(`hr.payroll.status.${r.status}`) },
      { key: 'employees', kind: 'int', value: (r) => r.employees },
      { key: 'basic', kind: 'money', value: (r) => r.basic, total: 'sum' },
      { key: 'allowances', kind: 'money', value: (r) => r.allowances, total: 'sum' },
      { key: 'overtime', kind: 'money', value: (r) => r.overtime, total: 'sum' },
      { key: 'tips', kind: 'money', value: (r) => r.tips, total: 'sum', hidden: true },
      { key: 'gross', kind: 'money', value: (r) => r.gross, total: 'sum' },
      { key: 'deductions', kind: 'money', value: (r) => r.deductions, total: 'sum' },
      { key: 'net', kind: 'money', value: (r) => r.net, total: 'sum' },
    ],
    chart: (_d, rows, x) =>
      rows.length
        ? {
            type: 'series',
            format: 'money',
            series: [
              { key: 'basic', label: x.t('rep.col.basic'), color: seriesColor(0), stack: 'p' },
              {
                key: 'allowances',
                label: x.t('rep.col.allowances'),
                color: seriesColor(1),
                stack: 'p',
              },
              {
                key: 'overtime',
                label: x.t('rep.col.overtime'),
                color: seriesColor(2),
                stack: 'p',
              },
            ],
            data: [...rows]
              .sort((a, b) => a.period.localeCompare(b.period))
              .map((r) => ({
                label: r.number,
                basic: r.basic,
                allowances: r.allowances,
                overtime: r.overtime,
              })),
          }
        : null,
    kpis: (_d, rows) => [
      { key: 'gross', value: sumOf(rows, (r) => r.gross), format: 'money' },
      { key: 'net', value: sumOf(rows, (r) => r.net), format: 'money' },
      { key: 'runs', value: rows.length, format: 'int' },
    ],
  }),
]

/* ─── Customers (Phase 5A) ──────────────────────────────────────────────── */

const customers: AnyReport[] = [
  define({
    id: 'customers-loyalty',
    area: 'customers',
    icon: HandCoins,
    permission: ['customers.view', 'loyalty.view'],
    period: 'none',
    branch: false,
    load: async () => {
      const [stats, loyalty] = await Promise.all([peopleFeeds.customers(), peopleFeeds.loyalty()])
      return { stats, loyalty }
    },
    rows: (data) =>
      Object.entries(data.loyalty.tiers).map(([tier, members]) => ({
        tier,
        members,
        share: percentOf(members, data.loyalty.members),
      })),
    rowId: (r) => r.tier,
    defaultSort: { id: 'members', desc: true },
    columns: (x) => [
      {
        key: 'tier',
        kind: 'text',
        value: (r) => x.t(`crm.tiers.${r.tier}`, { defaultValue: r.tier }),
      },
      { key: 'members', kind: 'int', value: (r) => r.members, total: 'sum' },
      { key: 'share', kind: 'pct', value: (r) => r.share },
    ],
    chart: (_d, rows, x) => ({
      type: 'donut',
      format: 'int',
      data: rows.map((r, i) => ({
        key: r.tier,
        label: x.t(`crm.tiers.${r.tier}`, { defaultValue: r.tier }),
        value: r.members,
        color: seriesColor(i),
      })),
    }),
    kpis: (data) => [
      { key: 'customers', value: data.stats.total, format: 'int' },
      { key: 'newThisMonth', value: data.stats.newThisMonth, format: 'int' },
      { key: 'returning', value: data.stats.returning, format: 'int' },
      { key: 'vip', value: data.stats.vip, format: 'int' },
      { key: 'atRisk', value: data.stats.atRisk, format: 'int' },
      { key: 'averageSpend', value: data.stats.averageSpend, format: 'money' },
      { key: 'pointsOutstanding', value: data.loyalty.pointsOutstanding, format: 'int' },
      { key: 'loyaltyLiability', value: data.loyalty.liability, format: 'money' },
    ],
  }),

  define({
    id: 'reservations',
    area: 'customers',
    icon: CalendarCheck,
    permission: 'reservations.view',
    load: (p) => peopleFeeds.reservations({ from: p.from, to: p.to, branchId: p.branchId }),
    rows: (data) => reservationStats(data),
    rowId: (r) => r.date,
    defaultSort: { id: 'date', desc: false },
    columns: () => [
      { key: 'date', kind: 'date', value: (r) => r.date },
      { key: 'bookings', kind: 'int', value: (r) => r.bookings, total: 'sum' },
      { key: 'covers', kind: 'int', value: (r) => r.covers, total: 'sum' },
      { key: 'completed', kind: 'int', value: (r) => r.completed, total: 'sum' },
      { key: 'noShows', kind: 'int', value: (r) => r.noShows, total: 'sum' },
      { key: 'cancelled', kind: 'int', value: (r) => r.cancelled, total: 'sum' },
      {
        key: 'noShowRate',
        kind: 'pct',
        value: (r) => r.noShowRate,
        total: (rows) =>
          percentOf(
            sumOf(rows, (r) => r.noShows),
            sumOf(rows, (r) => r.bookings - r.cancelled),
          ),
      },
    ],
    chart: (_d, rows, x) => ({
      type: 'series',
      format: 'int',
      series: [
        { key: 'completed', label: x.t('rep.col.completed'), color: seriesColor(0), stack: 'r' },
        { key: 'noShows', label: x.t('rep.col.noShows'), color: seriesColor(4), stack: 'r' },
        { key: 'cancelled', label: x.t('rep.col.cancelled'), color: MUTED_SERIES, stack: 'r' },
      ],
      data: rows.map((r) => ({
        label: x.day(r.date),
        title: x.f.date(r.date),
        completed: r.completed,
        noShows: r.noShows,
        cancelled: r.cancelled,
      })),
    }),
    kpis: (_d, rows) => {
      const live = sumOf(rows, (r) => r.bookings - r.cancelled)
      return [
        { key: 'bookings', value: sumOf(rows, (r) => r.bookings), format: 'int' },
        { key: 'covers', value: sumOf(rows, (r) => r.covers), format: 'int' },
        { key: 'noShows', value: sumOf(rows, (r) => r.noShows), format: 'int' },
        {
          key: 'noShowRate',
          value: percentOf(
            sumOf(rows, (r) => r.noShows),
            live,
          ),
          format: 'pct',
        },
      ]
    },
  }),

  define({
    id: 'reviews',
    area: 'customers',
    icon: Star,
    permission: 'customers.view',
    load: async (p) => {
      const range = { from: p.from, to: p.to, branchId: p.branchId }
      const [reviews, summary] = await Promise.all([
        peopleFeeds.reviews(range),
        peopleFeeds.reviewSummary(range),
      ])
      return { reviews, summary }
    },
    rows: (data) => data.reviews,
    rowId: (r) => r.id,
    defaultSort: { id: 'createdAt', desc: true },
    columns: (x) => [
      { key: 'createdAt', kind: 'dateTime', value: (r) => r.createdAt },
      { key: 'customer', kind: 'text', value: (r) => r.customerName },
      { key: 'source', kind: 'text', value: (r) => x.t(`crm.reviews.sources.${r.source}`) },
      { key: 'branch', kind: 'text', value: (r) => x.branchName(r.branchId) },
      { key: 'rating', kind: 'rating', value: (r) => r.rating },
      { key: 'comment', kind: 'text', value: (r) => r.comment },
      { key: 'resolved', kind: 'text', value: (r) => x.t(r.resolved ? 'common.yes' : 'common.no') },
    ],
    chart: (data, _rows, x) => ({
      type: 'hbar',
      format: 'int',
      data: ([5, 4, 3, 2, 1] as const).map((stars) => ({
        key: String(stars),
        label: x.t('rep.stars', { count: stars }),
        value: data.summary.distribution[stars] ?? 0,
      })),
    }),
    kpis: (data) => [
      {
        key: 'averageRating',
        value: data.summary.count ? data.summary.average : null,
        format: 'rating',
      },
      { key: 'reviewsCount', value: data.summary.count, format: 'int' },
      { key: 'unresolved', value: data.summary.unresolved, format: 'int' },
    ],
  }),
]

/* ─── Catalogue ─────────────────────────────────────────────────────────── */

export const REPORTS: AnyReport[] = [
  ...sales,
  ...menu,
  ...kitchen,
  ...inventory,
  ...finance,
  ...staff,
  ...customers,
]

export const AREA_ICONS: Record<ReportArea, LucideIcon> = {
  sales: TrendingUp,
  menu: ChefHat,
  kitchen: Flame,
  inventory: Store,
  finance: Landmark,
  staff: Users,
  customers: Star,
}

export const findReport = (id: string) => REPORTS.find((r) => r.id === id)
