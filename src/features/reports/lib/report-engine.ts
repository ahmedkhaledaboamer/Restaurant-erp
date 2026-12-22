/**
 * Pure helpers behind the reports center: client-side table paging/sorting/search over a report's
 * rows, column totals, and the aggregations that turn raw API data into report rows.
 */
import type { SortingState } from '@tanstack/react-table'
import type { Paginated } from '@/services/api/types'

/* ─── Columns ───────────────────────────────────────────────────────────── */

export type ColumnKind =
  | 'text'
  | 'money'
  | 'num'
  | 'int'
  | 'pct'
  | 'date'
  | 'dateTime'
  | 'month'
  | 'minutes'
  | 'hours'
  | 'rating'

export type CellValue = string | number | null

export interface ReportColumn<Row> {
  /** Also the i18n key: `rep.col.<key>` */
  key: string
  kind: ColumnKind
  value: (row: Row) => CellValue
  /** Footer figure: the column sum, or a custom figure such as a weighted average */
  total?: 'sum' | ((rows: Row[]) => number | null)
  /** Hidden by default (still available in the column menu and exports) */
  hidden?: boolean
}

const TEXT_KINDS: ColumnKind[] = ['text', 'date', 'dateTime', 'month']
export const isNumericKind = (kind: ColumnKind) => !TEXT_KINDS.includes(kind)

export interface RowsState {
  page: number
  pageSize: number
  sorting: SortingState
  q: string
}

function compare(a: CellValue, b: CellValue) {
  if (a === b) return 0
  // Empty values always sort last
  if (a === null || a === '') return 1
  if (b === null || b === '') return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b))
}

/** Search (text columns) and sort, without paging: what exports and prints use. */
export function filterAndSort<Row>(
  rows: Row[],
  columns: ReportColumn<Row>[],
  state: Pick<RowsState, 'sorting' | 'q'>,
): Row[] {
  const q = state.q.trim().toLowerCase()
  const text = columns.filter((c) => c.kind === 'text')
  let out = q
    ? rows.filter((r) =>
        text.some((c) =>
          String(c.value(r) ?? '')
            .toLowerCase()
            .includes(q),
        ),
      )
    : rows.slice()
  const sort = state.sorting[0]
  const col = sort && columns.find((c) => c.key === sort.id)
  if (sort && col) {
    const dir = sort.desc ? -1 : 1
    out = out
      .map((row, i) => ({ row, i, v: col.value(row) }))
      .sort((a, b) => {
        // keep empties last in both directions, and the original order for ties
        if (a.v === null || a.v === '' || b.v === null || b.v === '') return compare(a.v, b.v)
        return compare(a.v, b.v) * dir || a.i - b.i
      })
      .map((x) => x.row)
  }
  return out
}

/** One page of rows in the shape the shared DataTable expects from a server. */
export function pageRows<Row>(
  rows: Row[],
  columns: ReportColumn<Row>[],
  state: RowsState,
): Paginated<Row> {
  const all = filterAndSort(rows, columns, state)
  const pageCount = Math.max(1, Math.ceil(all.length / state.pageSize))
  const page = Math.min(Math.max(1, state.page), pageCount)
  return {
    data: all.slice((page - 1) * state.pageSize, page * state.pageSize),
    meta: { total: all.length, page, pageSize: state.pageSize, pageCount },
  }
}

const r2 = (n: number) => Math.round(n * 100) / 100

/** Footer totals for the columns that define one (null where a total makes no sense). */
export function columnTotals<Row>(
  rows: Row[],
  columns: ReportColumn<Row>[],
): Record<string, number | null> {
  const out: Record<string, number | null> = {}
  for (const c of columns) {
    if (!c.total) continue
    if (c.total === 'sum') {
      out[c.key] = r2(
        rows.reduce((s, r) => {
          const v = c.value(r)
          return s + (typeof v === 'number' ? v : 0)
        }, 0),
      )
    } else {
      out[c.key] = c.total(rows)
    }
  }
  return out
}

/** part ÷ whole × 100, one decimal; null when the whole is zero. */
export const percentOf = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 1000) / 10 : null

/* ─── Aggregations ──────────────────────────────────────────────────────── */

const dayMs = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
export const daysBetweenIso = (from: string, to: string) =>
  Math.round((dayMs(to) - dayMs(from)) / 86_400_000)

export interface ReservationDay {
  date: string
  bookings: number
  covers: number
  completed: number
  noShows: number
  cancelled: number
  /** No-shows ÷ bookings that were not cancelled */
  noShowRate: number | null
}

/** Reservations per day: bookings, covers, honoured, no-shows and cancellations. */
export function reservationStats(
  rows: { date: string; status: string; partySize: number }[],
): ReservationDay[] {
  const map = new Map<string, ReservationDay>()
  for (const r of rows) {
    const d = map.get(r.date) ?? {
      date: r.date,
      bookings: 0,
      covers: 0,
      completed: 0,
      noShows: 0,
      cancelled: 0,
      noShowRate: null,
    }
    d.bookings += 1
    if (r.status === 'cancelled') d.cancelled += 1
    else d.covers += r.partySize
    if (r.status === 'seated' || r.status === 'completed') d.completed += 1
    if (r.status === 'noShow') d.noShows += 1
    map.set(r.date, d)
  }
  return [...map.values()]
    .map((d) => ({ ...d, noShowRate: percentOf(d.noShows, d.bookings - d.cancelled) }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export interface AgingRow {
  supplierId: string
  supplierNameEn: string
  supplierNameAr: string
  invoices: number
  current: number
  d1to30: number
  d31to60: number
  d61to90: number
  d90plus: number
  total: number
}

export const AGING_BUCKETS = ['current', 'd1to30', 'd31to60', 'd61to90', 'd90plus'] as const

/** Open supplier balances by how far past their due date they are, per supplier. */
export function agingBySupplier(
  invoices: {
    supplierId: string
    supplierNameEn: string
    supplierNameAr: string
    dueDate: string
    balance: number
  }[],
  today: string,
): AgingRow[] {
  const map = new Map<string, AgingRow>()
  for (const inv of invoices) {
    if (inv.balance <= 0.005) continue
    const row = map.get(inv.supplierId) ?? {
      supplierId: inv.supplierId,
      supplierNameEn: inv.supplierNameEn,
      supplierNameAr: inv.supplierNameAr,
      invoices: 0,
      current: 0,
      d1to30: 0,
      d31to60: 0,
      d61to90: 0,
      d90plus: 0,
      total: 0,
    }
    const late = daysBetweenIso(inv.dueDate, today)
    const bucket =
      late <= 0
        ? 'current'
        : late <= 30
          ? 'd1to30'
          : late <= 60
            ? 'd31to60'
            : late <= 90
              ? 'd61to90'
              : 'd90plus'
    row[bucket] = r2(row[bucket] + inv.balance)
    row.total = r2(row.total + inv.balance)
    row.invoices += 1
    map.set(inv.supplierId, row)
  }
  return [...map.values()].sort((a, b) => b.total - a.total)
}

export interface SupplierPurchaseRow {
  supplierId: string
  supplierNameEn: string
  supplierNameAr: string
  invoices: number
  subtotal: number
  vat: number
  total: number
  paid: number
  balance: number
  share: number | null
}

/** Supplier invoices in a period, totalled per supplier (largest first). */
export function purchasesBySupplier(
  invoices: {
    supplierId: string
    supplierNameEn: string
    supplierNameAr: string
    subtotal: number
    vat: number
    total: number
    paid: number
    balance: number
  }[],
): SupplierPurchaseRow[] {
  const map = new Map<string, SupplierPurchaseRow>()
  for (const inv of invoices) {
    const row = map.get(inv.supplierId) ?? {
      supplierId: inv.supplierId,
      supplierNameEn: inv.supplierNameEn,
      supplierNameAr: inv.supplierNameAr,
      invoices: 0,
      subtotal: 0,
      vat: 0,
      total: 0,
      paid: 0,
      balance: 0,
      share: null,
    }
    row.invoices += 1
    row.subtotal = r2(row.subtotal + inv.subtotal)
    row.vat = r2(row.vat + inv.vat)
    row.total = r2(row.total + inv.total)
    row.paid = r2(row.paid + inv.paid)
    row.balance = r2(row.balance + inv.balance)
    map.set(inv.supplierId, row)
  }
  const rows = [...map.values()]
  const all = rows.reduce((s, r) => s + r.subtotal, 0)
  return rows
    .map((r) => ({ ...r, share: percentOf(r.subtotal, all) }))
    .sort((a, b) => b.subtotal - a.subtotal)
}

export interface DailyFigures {
  date: string
  branchId: string
  netSales: number
  orders: number
  guests: number
  grossSales: number
  discounts: number
  refunds: number
  voids: number
  vat: number
  tips: number
}

export interface BranchRow {
  branchId: string
  orders: number
  guests: number
  netSales: number
  discounts: number
  refunds: number
  voids: number
  averageTicket: number
  share: number | null
}

/** Daily branch figures rolled up per branch. */
export function salesByBranch(days: DailyFigures[]): BranchRow[] {
  const map = new Map<string, BranchRow>()
  for (const d of days) {
    const row = map.get(d.branchId) ?? {
      branchId: d.branchId,
      orders: 0,
      guests: 0,
      netSales: 0,
      discounts: 0,
      refunds: 0,
      voids: 0,
      averageTicket: 0,
      share: null,
    }
    row.orders += d.orders
    row.guests += d.guests
    row.netSales = r2(row.netSales + d.netSales)
    row.discounts = r2(row.discounts + d.discounts)
    row.refunds = r2(row.refunds + d.refunds)
    row.voids = r2(row.voids + d.voids)
    map.set(d.branchId, row)
  }
  const rows = [...map.values()]
  const all = rows.reduce((s, r) => s + r.netSales, 0)
  return rows
    .map((r) => ({
      ...r,
      averageTicket: r.orders ? r2(r.netSales / r.orders) : 0,
      share: percentOf(r.netSales, all),
    }))
    .sort((a, b) => b.netSales - a.netSales)
}

export interface DayRow extends Omit<DailyFigures, 'branchId'> {
  averageTicket: number
  /** Discounts ÷ gross sales */
  discountRate: number | null
}

/** Daily figures summed across branches (oldest first). */
export function salesByDay(days: DailyFigures[]): DayRow[] {
  const map = new Map<string, DayRow>()
  for (const d of days) {
    const row = map.get(d.date) ?? {
      date: d.date,
      netSales: 0,
      orders: 0,
      guests: 0,
      grossSales: 0,
      discounts: 0,
      refunds: 0,
      voids: 0,
      vat: 0,
      tips: 0,
      averageTicket: 0,
      discountRate: null,
    }
    row.netSales = r2(row.netSales + d.netSales)
    row.orders += d.orders
    row.guests += d.guests
    row.grossSales = r2(row.grossSales + d.grossSales)
    row.discounts = r2(row.discounts + d.discounts)
    row.refunds = r2(row.refunds + d.refunds)
    row.voids = r2(row.voids + d.voids)
    row.vat = r2(row.vat + d.vat)
    row.tips = r2(row.tips + d.tips)
    map.set(d.date, row)
  }
  return [...map.values()]
    .map((r) => ({
      ...r,
      averageTicket: r.orders ? r2(r.netSales / r.orders) : 0,
      discountRate: percentOf(r.discounts, r.grossSales),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export interface StatementNode {
  key: string
  code: string | null
  nameEn: string
  nameAr: string
  isGroup: boolean
  amount: number
  compare: number | null
  children: StatementNode[]
}

export interface StatementLine {
  key: string
  depth: number
  code: string | null
  nameEn: string
  nameAr: string
  isGroup: boolean
  amount: number
  compare: number | null
  change: number | null
}

/** A statement tree as indented lines (groups first, then their children). */
export function flattenStatement(nodes: StatementNode[], depth = 0): StatementLine[] {
  return nodes.flatMap((n) => [
    {
      key: n.key,
      depth,
      code: n.code,
      nameEn: n.nameEn,
      nameAr: n.nameAr,
      isGroup: n.isGroup,
      amount: n.amount,
      compare: n.compare,
      change:
        n.compare === null || Math.abs(n.compare) < 1
          ? null
          : Math.round(((n.amount - n.compare) / Math.abs(n.compare)) * 1000) / 10,
    },
    ...flattenStatement(n.children, depth + 1),
  ])
}
