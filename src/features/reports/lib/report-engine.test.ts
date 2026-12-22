import { describe, expect, it } from 'vitest'
import {
  agingBySupplier,
  columnTotals,
  flattenStatement,
  pageRows,
  purchasesBySupplier,
  type ReportColumn,
  reservationStats,
  salesByBranch,
  salesByDay,
} from './report-engine'

interface Row {
  name: string
  qty: number | null
  amount: number
}

const rows: Row[] = [
  { name: 'Shawarma', qty: 5, amount: 100 },
  { name: 'Falafel', qty: null, amount: 40 },
  { name: 'Hummus', qty: 8, amount: 60 },
  { name: 'Shish tawook', qty: 2, amount: 80 },
]
const columns: ReportColumn<Row>[] = [
  { key: 'name', kind: 'text', value: (r) => r.name },
  { key: 'qty', kind: 'int', value: (r) => r.qty, total: 'sum' },
  {
    key: 'amount',
    kind: 'money',
    value: (r) => r.amount,
    total: (all) => Math.max(...all.map((r) => r.amount)),
  },
]

describe('pageRows', () => {
  it('searches text columns, sorts with empty values last and pages', () => {
    const asc = pageRows(rows, columns, {
      page: 1,
      pageSize: 2,
      sorting: [{ id: 'qty', desc: false }],
      q: '',
    })
    expect(asc.data.map((r) => r.name)).toEqual(['Shish tawook', 'Shawarma'])
    expect(asc.meta).toEqual({ total: 4, page: 1, pageSize: 2, pageCount: 2 })
    const desc = pageRows(rows, columns, {
      page: 2,
      pageSize: 2,
      sorting: [{ id: 'qty', desc: true }],
      q: '',
    })
    // null stays last when sorting descending too
    expect(desc.data.map((r) => r.name)).toEqual(['Shish tawook', 'Falafel'])
    const found = pageRows(rows, columns, { page: 1, pageSize: 10, sorting: [], q: 'SH' })
    expect(found.data.map((r) => r.name)).toEqual(['Shawarma', 'Shish tawook'])
  })

  it('clamps the page to the last page', () => {
    const p = pageRows(rows, columns, { page: 9, pageSize: 3, sorting: [], q: '' })
    expect(p.meta.page).toBe(2)
    expect(p.data).toHaveLength(1)
  })
})

describe('columnTotals', () => {
  it('sums numeric cells (ignoring empties) and runs custom totals', () => {
    expect(columnTotals(rows, columns)).toEqual({ qty: 15, amount: 100 })
  })
})

describe('reservationStats', () => {
  it('counts bookings, covers, honoured, no-shows and the no-show rate per day', () => {
    const days = reservationStats([
      { date: '2026-12-02', status: 'completed', partySize: 4 },
      { date: '2026-12-01', status: 'noShow', partySize: 2 },
      { date: '2026-12-01', status: 'seated', partySize: 3 },
      { date: '2026-12-01', status: 'cancelled', partySize: 6 },
      { date: '2026-12-01', status: 'confirmed', partySize: 2 },
    ])
    expect(days.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-02'])
    expect(days[0]).toEqual({
      date: '2026-12-01',
      bookings: 4,
      covers: 7,
      completed: 1,
      noShows: 1,
      cancelled: 1,
      noShowRate: 33.3,
    })
    expect(days[1]!.noShowRate).toBe(0)
  })
})

describe('agingBySupplier', () => {
  it('buckets open balances by days past due and skips settled invoices', () => {
    const inv = (supplierId: string, dueDate: string, balance: number) => ({
      supplierId,
      supplierNameEn: supplierId,
      supplierNameAr: supplierId,
      dueDate,
      balance,
    })
    const rows = agingBySupplier(
      [
        inv('a', '2026-12-25', 100), // not due yet
        inv('a', '2026-12-22', 50), // due today → current
        inv('a', '2026-12-01', 20), // 21 days
        inv('b', '2026-10-01', 300), // 82 days
        inv('b', '2026-08-01', 10), // 143 days
        inv('b', '2026-11-01', 0), // paid
      ],
      '2026-12-22',
    )
    expect(rows.map((r) => r.supplierId)).toEqual(['b', 'a'])
    expect(rows[1]).toMatchObject({ current: 150, d1to30: 20, total: 170, invoices: 3 })
    expect(rows[0]).toMatchObject({ d61to90: 300, d90plus: 10, total: 310, invoices: 2 })
  })
})

describe('purchasesBySupplier', () => {
  it('totals invoices per supplier with each supplier’s share of the subtotal', () => {
    const row = (supplierId: string, subtotal: number, paid: number) => ({
      supplierId,
      supplierNameEn: supplierId,
      supplierNameAr: supplierId,
      subtotal,
      vat: subtotal * 0.05,
      total: subtotal * 1.05,
      paid,
      balance: subtotal * 1.05 - paid,
    })
    const out = purchasesBySupplier([row('a', 100, 105), row('b', 300, 0), row('a', 100, 0)])
    expect(out.map((r) => [r.supplierId, r.invoices, r.subtotal, r.share])).toEqual([
      ['b', 1, 300, 60],
      ['a', 2, 200, 40],
    ])
    expect(out[1]!.balance).toBe(105)
  })
})

describe('salesByBranch / salesByDay', () => {
  const day = (date: string, branchId: string, netSales: number, orders: number) => ({
    date,
    branchId,
    netSales,
    orders,
    guests: orders * 2,
    grossSales: netSales * 1.1,
    discounts: netSales * 0.05,
    refunds: 0,
    voids: 1,
    vat: netSales * 0.05,
    tips: 2,
  })
  const days = [
    day('2026-12-01', 'b1', 1000, 10),
    day('2026-12-02', 'b1', 500, 5),
    day('2026-12-01', 'b2', 500, 20),
  ]

  it('rolls days up per branch with average ticket and share', () => {
    const out = salesByBranch(days)
    expect(out.map((b) => [b.branchId, b.netSales, b.orders, b.averageTicket, b.share])).toEqual([
      ['b1', 1500, 15, 100, 75],
      ['b2', 500, 20, 25, 25],
    ])
  })

  it('sums branches per day with the discount rate', () => {
    const out = salesByDay(days)
    expect(out.map((d) => [d.date, d.netSales, d.orders, d.voids])).toEqual([
      ['2026-12-01', 1500, 30, 2],
      ['2026-12-02', 500, 5, 1],
    ])
    expect(out[0]!.discountRate).toBe(4.5)
    expect(out[0]!.averageTicket).toBe(50)
  })
})

describe('flattenStatement', () => {
  it('indents children under their group and computes the change', () => {
    const lines = flattenStatement([
      {
        key: 'rev',
        code: null,
        nameEn: 'Revenue',
        nameAr: 'الإيرادات',
        isGroup: true,
        amount: 1200,
        compare: 1000,
        children: [
          {
            key: '4100',
            code: '4100',
            nameEn: 'Food sales',
            nameAr: 'مبيعات الطعام',
            isGroup: false,
            amount: 1200,
            compare: 0,
            children: [],
          },
        ],
      },
    ])
    expect(lines.map((l) => [l.key, l.depth, l.change])).toEqual([
      ['rev', 0, 20],
      ['4100', 1, null],
    ])
  })
})
