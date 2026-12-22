/**
 * The general ledger. Automatic entries are derived at request time from the documents of
 * every module (sales, refunds, card and platform settlements, cash deposits, stock movements,
 * supplier invoices / payments / returns, expenses, payroll, depreciation); manual entries and
 * reversals are stored in `fin.journals`. The result is cached until a source changes.
 */
import type {
  JournalEntry,
  JournalLine,
  JournalSource,
  SettlementRow,
  SettlementStatus,
} from '@/features/accounting/schemas/accounting.schema'
import { fromFils, toFils, withRounding } from '@/features/accounting/lib/journal'
import type { AccountTotals } from '@/features/accounting/lib/statements'
import { AGGREGATORS, type Aggregator } from '@/features/orders/schemas/order.schema'
import type { MockDb } from '../db'
import { ACC, accountId, EXPENSE_ACCOUNT } from './accounts'
import {
  amount,
  daysInMonth,
  estimatedMonthly,
  monthEnd,
  nextMonth,
  runCostsByMonth,
} from './payroll'
import {
  addDays,
  boBranchId,
  collectFacts,
  daysBetween,
  type DayFacts,
  dubaiDate,
  exVat,
  hash01,
  r2,
  weekdayOf,
} from './facts'

/* ─── Constants ─────────────────────────────────────────────────────────── */

export const OPENING = {
  bank: 650_000,
  cashFloat: 3_000,
  equipment: 720_000,
  fitOut: 900_000,
  capital: 1_900_000,
  /** Months of depreciation already charged when the books start */
  ageMonths: 12,
}
export const DEPRECIATION = { equipmentMonths: 60, fitOutMonths: 84 }
const monthlyDepreciation = () =>
  r2(OPENING.equipment / DEPRECIATION.equipmentMonths + OPENING.fitOut / DEPRECIATION.fitOutMonths)

const SOURCE_ORDER: Record<JournalSource, number> = {
  opening: 0,
  sales: 1,
  refund: 2,
  cardSettlement: 3,
  cashDeposit: 4,
  aggregatorSettlement: 5,
  cogs: 6,
  stock: 7,
  supplierInvoice: 8,
  supplierPayment: 9,
  supplierReturn: 10,
  expense: 11,
  payroll: 12,
  payrollEstimate: 12,
  depreciation: 13,
  transfer: 14,
  manual: 15,
  reversal: 16,
}

/* ─── Entry builder ─────────────────────────────────────────────────────── */

type MaybeLine = JournalLine | null

/** A debit (positive) or credit (negative) on an account code. */
export function post(code: string, amount: number, branchId: string | null, memo = ''): MaybeLine {
  const fils = toFils(amount)
  if (fils === 0) return null
  return {
    accountId: accountId(code),
    debit: fils > 0 ? fromFils(fils) : 0,
    credit: fils < 0 ? fromFils(-fils) : 0,
    branchId,
    memo,
  }
}

interface EntryInput {
  id: string
  number: string
  date: string
  memo: string
  source: JournalSource
  reference?: JournalEntry['reference']
  branchId: string | null
  lines: MaybeLine[]
  /** Account code that absorbs fils left over by rounding */
  roundTo?: string
  createdAt?: string
  createdBy?: string | null
}

function makeEntry(e: EntryInput): JournalEntry | null {
  const lines = e.lines.filter((l): l is JournalLine => l !== null)
  if (!lines.length) return null
  const balanced = withRounding(lines, (debit, credit) => ({
    accountId: accountId(e.roundTo ?? ACC.other),
    debit,
    credit,
    branchId: e.branchId,
    memo: 'Rounding',
  }))
  return {
    id: e.id,
    number: e.number,
    date: e.date,
    memo: e.memo,
    source: e.source,
    reference: e.reference ?? null,
    branchId: e.branchId,
    lines: balanced,
    createdBy: e.createdBy ?? null,
    createdAt: e.createdAt ?? `${e.date}T23:59:00+04:00`,
    readOnly: true,
    reversedBy: null,
    reverses: null,
  }
}

const compact = (date: string) => date.replace(/-/g, '')

/* ─── Settlements ───────────────────────────────────────────────────────── */

export const settlementId = (aggregator: Aggregator, branchId: string, from: string) =>
  `stl_${aggregator}_${branchId}_${compact(from)}`

function buildSettlements(db: MockDb, facts: DayFacts[], today: string): SettlementRow[] {
  const fin = db.fin
  const weeks = new Map<
    string,
    {
      from: string
      to: string
      branchId: string
      byAgg: Map<Aggregator, { orders: number; gross: number }>
    }
  >()
  for (const f of facts) {
    const monday = addDays(f.date, -weekdayOf(f.date))
    const key = `${f.branchId}|${monday}`
    let w = weeks.get(key)
    if (!w) {
      const from = monday < fin.startDate ? fin.startDate : monday
      weeks.set(key, (w = { from, to: addDays(monday, 6), branchId: f.branchId, byAgg: new Map() }))
    }
    for (const a of AGGREGATORS) {
      const cur = w.byAgg.get(a) ?? { orders: 0, gross: 0 }
      cur.orders += f.aggregators[a].orders
      cur.gross += f.aggregators[a].total
      w.byAgg.set(a, cur)
    }
  }
  const overrides = new Map(fin.settlements.map((s) => [s.id, s]))
  const rows: SettlementRow[] = []
  for (const w of weeks.values()) {
    for (const [aggregator, v] of w.byAgg) {
      const gross = r2(v.gross)
      if (gross <= 0) continue
      const id = settlementId(aggregator, w.branchId, w.from)
      const rate = fin.commission[aggregator]
      const commission = r2(gross * rate)
      const expected = r2(gross - commission)
      const saved = overrides.get(id)
      let received: number | null = null
      let receivedAt: string | null = null
      let reference = ''
      if (saved) {
        received = saved.received
        receivedAt = saved.receivedAt
        reference = saved.reference
      } else if (addDays(w.to, 9) <= today) {
        const roll = hash01(id)
        received =
          roll < 0.85
            ? expected
            : roll < 0.95
              ? r2(expected * (1 - 0.01 - hash01(`${id}s`) * 0.02))
              : r2(expected * (1 + 0.005 + hash01(`${id}o`) * 0.01))
        receivedAt = addDays(w.to, 7)
        reference = `${aggregator.slice(0, 3).toUpperCase()}-${compact(w.to)}-${w.branchId.slice(3).toUpperCase()}`
      }
      const difference = received === null ? null : r2(received - expected)
      const status: SettlementStatus =
        difference === null
          ? 'pending'
          : Math.abs(difference) < 0.01
            ? 'matched'
            : difference < 0
              ? 'short'
              : 'over'
      rows.push({
        id,
        aggregator,
        branchId: w.branchId,
        from: w.from,
        to: w.to,
        orders: Math.round(v.orders),
        gross,
        commissionRate: rate,
        commission,
        expected,
        received,
        receivedAt,
        reference,
        difference,
        status,
      })
    }
  }
  return rows.sort(
    (a, b) =>
      b.from.localeCompare(a.from) ||
      a.branchId.localeCompare(b.branchId) ||
      a.aggregator.localeCompare(b.aggregator),
  )
}

/* ─── Payroll adapter (Phase 5A) ────────────────────────────────────────── */

export function payrollRuns(db: MockDb) {
  return (db.people?.payrollRuns ?? []).filter(
    (r) => r.status === 'approved' || r.status === 'paid',
  )
}

/* ─── Build ─────────────────────────────────────────────────────────────── */

export interface Ledger {
  today: string
  startDate: string
  entries: JournalEntry[]
  byId: Map<string, JournalEntry>
  /** Every branch-day from the start of the books to today (no item detail) */
  facts: DayFacts[]
  settlements: SettlementRow[]
}

function signature(db: MockDb, today: string) {
  let h = 2166136261
  const mix = (v: string | number) => {
    const s = String(v)
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
    h = Math.imul(h ^ 124, 16777619)
  }
  mix(today)
  mix(db.profile.vatPercent)
  mix(db.orders.length)
  let sum = 0
  for (const o of db.orders)
    sum +=
      o.totals.total +
      o.totals.refunded * 3 +
      o.totals.tips * 7 +
      o.status.length * 11 +
      o.payments.length
  mix(sum.toFixed(2))
  const bo = db.bo
  mix(`${bo.movements.length}|${bo.invoices.length}|${bo.payments.length}|${bo.returns.length}`)
  mix(bo.invoices.reduce((s, i) => s + i.total, 0).toFixed(2))
  mix(bo.payments.reduce((s, p) => s + p.amount, 0).toFixed(2))
  const fin = db.fin
  for (const e of fin.expenses)
    mix(`${e.id}${e.date}${e.total}${e.category}${e.branchId}${e.paidFrom}`)
  for (const j of fin.journals) mix(`${j.id}${j.date}${j.reversedBy ?? ''}${j.lines.length}`)
  for (const d of fin.deposits) mix(`${d.id}${d.amount}${d.accountId}`)
  for (const t of fin.transfers) mix(`${t.id}${t.amount}`)
  for (const s of fin.settlements) mix(`${s.id}${s.received}${s.receivedAt}`)
  mix(JSON.stringify(fin.commission) + JSON.stringify(fin.fees) + fin.startDate)
  for (const r of db.people?.payrollRuns ?? [])
    mix(`${r.id}${r.status}${r.totals.net}${r.paidAt ?? ''}`)
  for (const a of db.people?.advances ?? []) mix(`${a.id}${a.amount}${a.approvedBy ? 1 : 0}`)
  for (const e of db.people?.employees ?? [])
    mix(`${e.id}${e.status}${e.branchId}${e.hireDate}${JSON.stringify(e.salary ?? null)}`)
  return h >>> 0
}

let cache: { db: MockDb; sig: number; ledger: Ledger } | null = null

export function getLedger(db: MockDb): Ledger {
  const today = dubaiDate(Date.now())
  const sig = signature(db, today)
  if (cache && cache.db === db && cache.sig === sig) return cache.ledger
  const ledger = buildLedger(db, today)
  cache = { db, sig, ledger }
  return ledger
}

function buildLedger(db: MockDb, today: string): Ledger {
  const fin = db.fin
  const bo = db.bo
  const rate = db.profile.vatPercent
  const start = fin.startDate
  const branchCode = new Map(db.branches.map((b) => [b.id, b.code.replace('-', '')]))
  const code = (branchId: string | null) =>
    branchId ? (branchCode.get(branchId) ?? branchId) : 'HQ'
  const boBranch = boBranchId(bo)
  const storeBranch = new Map(bo.stores.map((s) => [s.id, s.branchId]))
  const supplierName = new Map(bo.suppliers.map((s) => [s.id, s.nameEn]))

  const facts = collectFacts(
    {
      orders: db.orders,
      history: fin.history,
      hours: fin.hours,
      items: db.menu.items,
      bo,
      vatRate: rate,
    },
    { from: start, to: today },
  )
  const settlements = buildSettlements(db, facts, today)

  const entries: JournalEntry[] = []
  const pre: JournalLine[] = []
  const push = (e: JournalEntry | null) => {
    if (!e) return
    // Before the books start: balance-sheet lines join the opening balances, results go to equity
    if (e.date < start)
      pre.push(
        ...e.lines.map((l) => ({
          ...l,
          accountId: /^acc_[456]/.test(l.accountId) ? accountId(ACC.retained) : l.accountId,
          branchId: null,
        })),
      )
    else entries.push(e)
  }

  /* Sales, refunds, settlements of card and online payments, history cash deposits */
  const cashOut = new Map<string, number>()
  const spend = (branchId: string | null, date: string, amount: number) => {
    const k = `${branchId}|${date}`
    cashOut.set(k, (cashOut.get(k) ?? 0) + amount)
  }
  for (const e of fin.expenses) if (e.paidFrom === 'cashDrawer') spend(e.branchId, e.date, e.total)
  for (const p of bo.payments)
    if (p.method === 'cash') spend(boBranch, p.date.slice(0, 10), p.amount)
  /** Cash in each drawer above the float, banked the next morning on summarised days */
  const drawer = new Map<string, number>()

  for (const f of facts) {
    const b = f.branchId
    const tag = `${compact(f.date)}-${code(b)}`
    const ref = { kind: 'salesDay', id: `${b}|${f.date}`, label: `${code(b)} ${f.date}` }
    push(
      makeEntry({
        id: `je_sal_${b}_${compact(f.date)}`,
        number: `SAL-${tag}`,
        date: f.date,
        memo: `Daily sales — ${f.orders} orders`,
        source: 'sales',
        reference: ref,
        branchId: b,
        roundTo: ACC.sales,
        lines: [
          post(ACC.cash, f.payments.cash, b),
          post(ACC.card, f.payments.card + f.tips, b),
          post(ACC.online, f.payments.online, b),
          post(ACC.aggregators, f.payments.aggregator, b),
          post(ACC.sales, -exVat(f.gross, rate), b),
          post(ACC.discounts, exVat(f.discounts, rate), b),
          post(ACC.serviceCharge, -exVat(f.serviceCharge, rate), b),
          post(ACC.deliveryFees, -exVat(f.deliveryFees, rate), b),
          post(ACC.vatOutput, -f.vat, b),
          post(ACC.tips, -f.tips, b),
        ],
      }),
    )
    if (f.refunds > 0)
      push(
        makeEntry({
          id: `je_rfd_${b}_${compact(f.date)}`,
          number: `RFD-${tag}`,
          date: f.date,
          memo: 'Refunds',
          source: 'refund',
          reference: ref,
          branchId: b,
          roundTo: ACC.returns,
          lines: [
            post(ACC.returns, f.refunds - f.refundsVat, b),
            post(ACC.vatOutput, f.refundsVat, b),
            post(ACC.cash, -f.refundsBy.cash, b),
            post(ACC.card, -f.refundsBy.card, b),
            post(ACC.online, -f.refundsBy.online, b),
          ],
        }),
      )
    const next = addDays(f.date, 1)
    if (next > today) continue
    const settle = (kind: 'card' | 'online', amount: number) => {
      if (amount <= 0.004) return
      const fee = r2(amount * fin.fees[kind])
      const clearing = kind === 'card' ? ACC.card : ACC.online
      push(
        makeEntry({
          id: `je_${kind}_${b}_${compact(f.date)}`,
          number: `${kind === 'card' ? 'CRD' : 'ONL'}-${tag}`,
          date: next,
          memo: kind === 'card' ? 'Card terminal settlement' : 'Payment gateway payout',
          source: 'cardSettlement',
          reference: ref,
          branchId: b,
          lines: [
            post(ACC.bank, amount - fee, b),
            post(ACC.bankCharges, fee, b),
            post(clearing, -amount, b),
          ],
        }),
      )
    }
    settle('card', f.payments.card + f.tips - f.refundsBy.card)
    settle('online', f.payments.online - f.refundsBy.online)
    const inDrawer =
      (drawer.get(b) ?? 0) +
      f.payments.cash -
      f.refundsBy.cash -
      (cashOut.get(`${b}|${f.date}`) ?? 0)
    drawer.set(b, inDrawer)
    if (f.summary) {
      const amount = r2(inDrawer)
      if (amount > 0) drawer.set(b, 0)
      if (amount > 0)
        push(
          makeEntry({
            id: `je_dep_${b}_${compact(f.date)}`,
            number: `DEP-${tag}`,
            date: next,
            memo: 'Cash deposited to bank',
            source: 'cashDeposit',
            reference: ref,
            branchId: b,
            lines: [post(ACC.bank, amount, b), post(ACC.cash, -amount, b)],
          }),
        )
    }
  }

  /* Shift cash deposits recorded in the app */
  for (const d of fin.deposits)
    push(
      makeEntry({
        id: `je_${d.id}`,
        number: d.number,
        date: d.date,
        memo: `Shift cash deposit${d.reference ? ` — ${d.reference}` : ''}`,
        source: 'cashDeposit',
        reference: { kind: 'deposit', id: d.id, label: d.number },
        branchId: d.branchId,
        createdAt: d.createdAt,
        createdBy: d.by,
        lines: [
          {
            accountId: d.accountId,
            debit: r2(d.amount),
            credit: 0,
            branchId: d.branchId,
            memo: '',
          },
          post(ACC.cash, -d.amount, d.branchId),
        ],
      }),
    )

  /* Delivery-platform payouts */
  for (const s of settlements) {
    if (s.received === null || !s.receivedAt) continue
    const agg = s.aggregator.slice(0, 3).toUpperCase()
    push(
      makeEntry({
        id: `je_${s.id}`,
        number: `AGG-${compact(s.from)}-${code(s.branchId)}-${agg}`,
        date: s.receivedAt,
        memo: `${s.aggregator} payout ${s.from} – ${s.to}`,
        source: 'aggregatorSettlement',
        reference: { kind: 'settlement', id: s.id, label: s.reference || s.id },
        branchId: s.branchId,
        lines: [
          post(ACC.bank, s.received, s.branchId),
          post(ACC.commission, s.commission, s.branchId),
          post(ACC.settlementDiff, s.expected - s.received, s.branchId),
          post(ACC.aggregators, -s.gross, s.branchId),
        ],
      }),
    )
  }

  /* Stock movements (back office): cost of sales, waste, variances, receipts */
  const stock = new Map<string, number>()
  for (const m of bo.movements) {
    const type = m[1]
    if (type === 'return_to_supplier') continue
    const group =
      type === 'sale'
        ? 'sale'
        : type === 'waste'
          ? 'waste'
          : type === 'purchase'
            ? 'purchase'
            : type.startsWith('transfer')
              ? 'transfer'
              : 'variance'
    const branchId = storeBranch.get(m[3]) ?? boBranch ?? 'unknown'
    const key = `${dubaiDate(m[11])}|${group}|${branchId}`
    stock.set(key, (stock.get(key) ?? 0) + m[4] * m[5])
  }
  const counter: Record<string, string> = {
    sale: ACC.foodCost,
    waste: ACC.waste,
    variance: ACC.variance,
    transfer: ACC.variance,
    purchase: ACC.grni,
  }
  const stockMemo: Record<string, string> = {
    sale: 'Cost of food sold (recipes)',
    waste: 'Waste written off',
    variance: 'Stock count and adjustment variance',
    transfer: 'Transfer differences between stores',
    purchase: 'Goods received into stock',
  }
  for (const [key, value] of stock) {
    const [date, group, branchId] = key.split('|') as [string, string, string]
    push(
      makeEntry({
        id: `je_stk_${group}_${branchId}_${compact(date)}`,
        number: `STK-${compact(date)}-${group.toUpperCase().slice(0, 4)}-${code(branchId)}`,
        date,
        memo: stockMemo[group]!,
        source: group === 'sale' ? 'cogs' : 'stock',
        branchId,
        lines: [post(ACC.inventory, value, branchId), post(counter[group]!, -value, branchId)],
      }),
    )
  }

  /* Purchasing */
  for (const inv of bo.invoices) {
    const date = inv.invoiceDate.slice(0, 10)
    push(
      makeEntry({
        id: `je_inv_${inv.id}`,
        number: `PI-${inv.number}`,
        date,
        memo: `Supplier invoice — ${supplierName.get(inv.supplierId) ?? ''}`,
        source: 'supplierInvoice',
        reference: { kind: 'supplierInvoice', id: inv.id, label: inv.number },
        branchId: boBranch,
        createdAt: inv.createdAt,
        lines: [
          post(ACC.grni, inv.subtotal, boBranch),
          post(ACC.vatInput, inv.vat, boBranch),
          post(ACC.payables, -inv.total, boBranch),
        ],
      }),
    )
  }
  for (const p of bo.payments)
    push(
      makeEntry({
        id: `je_pay_${p.id}`,
        number: p.number,
        date: p.date.slice(0, 10),
        memo: `Supplier payment — ${supplierName.get(p.supplierId) ?? ''}`,
        source: 'supplierPayment',
        reference: { kind: 'supplierPayment', id: p.id, label: p.number },
        branchId: boBranch,
        createdAt: p.createdAt,
        createdBy: p.createdBy,
        lines: [
          post(ACC.payables, p.amount, boBranch),
          post(p.method === 'cash' ? ACC.cash : ACC.bank, -p.amount, boBranch),
        ],
      }),
    )
  for (const r of bo.returns)
    push(
      makeEntry({
        id: `je_ret_${r.id}`,
        number: r.number,
        date: r.date.slice(0, 10),
        memo: `Return to supplier — ${supplierName.get(r.supplierId) ?? ''}`,
        source: 'supplierReturn',
        reference: { kind: 'supplierReturn', id: r.id, label: r.number },
        branchId: storeBranch.get(r.storeId) ?? boBranch,
        createdAt: r.createdAt,
        createdBy: r.createdBy,
        lines: [
          post(ACC.payables, r.total, storeBranch.get(r.storeId) ?? boBranch),
          post(ACC.inventory, -r.subtotal, storeBranch.get(r.storeId) ?? boBranch),
          post(ACC.vatInput, -r.vat, storeBranch.get(r.storeId) ?? boBranch),
        ],
      }),
    )

  /* Expenses */
  for (const e of fin.expenses)
    push(
      makeEntry({
        id: `je_${e.id}`,
        number: e.number,
        date: e.date,
        memo: `${e.description}${e.vendor ? ` — ${e.vendor}` : ''}`,
        source: 'expense',
        reference: { kind: 'expense', id: e.id, label: e.number },
        branchId: e.branchId,
        createdAt: e.createdAt,
        createdBy: e.createdBy,
        lines: [
          post(EXPENSE_ACCOUNT[e.category] ?? ACC.other, e.amount, e.branchId),
          post(ACC.vatInput, e.vat, e.branchId),
          post(e.paidFrom === 'cashDrawer' ? ACC.cash : ACC.bank, -e.total, e.branchId),
        ],
      }),
    )

  /* Payroll (Phase 5A): accrual per branch when approved, payment when paid */
  for (const run of payrollRuns(db)) {
    const byBranch = new Map<
      string,
      { gross: number; tips: number; advance: number; otherDed: number; net: number }
    >()
    // 5A's runs may still be in progress: tolerate missing lines or amounts
    const lines: unknown = run.lines
    for (const l of Array.isArray(lines) ? (lines as typeof run.lines) : []) {
      if (!l.branchId) continue
      const cur = byBranch.get(l.branchId) ?? { gross: 0, tips: 0, advance: 0, otherDed: 0, net: 0 }
      const advance = amount(l.deductions?.advance)
      cur.gross += amount(l.gross)
      cur.tips += amount(l.tips)
      cur.advance += advance
      cur.otherDed += amount(l.totalDeductions) - advance
      cur.net += amount(l.net)
      byBranch.set(l.branchId, cur)
    }
    const end = monthEnd(run.period)
    const accrual = end <= today ? end : (run.approvedAt ?? run.createdAt).slice(0, 10)
    for (const [b, v] of byBranch) {
      push(
        makeEntry({
          id: `je_pr_${run.id}_${b}`,
          number: `PR-${run.number}-${code(b)}`,
          date: accrual,
          memo: `Payroll ${run.period}`,
          source: 'payroll',
          reference: { kind: 'payrollRun', id: run.id, label: run.number },
          branchId: b,
          createdBy: run.approvedBy?.id ?? null,
          roundTo: ACC.salaries,
          lines: [
            post(ACC.salaries, v.gross - v.tips - v.otherDed, b),
            post(ACC.tips, v.tips, b),
            post(ACC.salariesPayable, -v.net, b),
            post(ACC.advances, -v.advance, b),
          ],
        }),
      )
      if (run.status === 'paid' && run.paidAt)
        push(
          makeEntry({
            id: `je_prp_${run.id}_${b}`,
            number: `PRP-${run.number}-${code(b)}`,
            date: dubaiDate(Date.parse(run.paidAt)),
            memo: `Salaries paid ${run.period} (WPS)`,
            source: 'payroll',
            reference: { kind: 'payrollRun', id: run.id, label: run.number },
            branchId: b,
            lines: [
              post(ACC.salariesPayable, v.net, b),
              post(run.paidFrom === 'cash' ? ACC.cash : ACC.bank, -v.net, b),
            ],
          }),
        )
    }
  }
  /* Months (per branch) without an approved run: estimated accrual from active employees'
     basic + allowances, prorated to the days on the books. The real run replaces it. */
  const realPayroll = runCostsByMonth(db)
  for (let month = start.slice(0, 7); month <= today.slice(0, 7); month = nextMonth(month)) {
    const from = `${month}-01` < start ? start : `${month}-01`
    const to = monthEnd(month) > today ? today : monthEnd(month)
    const share = daysBetween(from, to) / daysInMonth(month)
    const real = realPayroll.get(month)
    for (const [b, monthly] of estimatedMonthly(db, month)) {
      if (real?.has(b)) continue
      const value = Math.round(monthly * share * 100) / 100
      if (value <= 0) continue
      push(
        makeEntry({
          id: `je_pre_${month}_${b}`,
          number: `PRE-${month}-${code(b)}`,
          date: to,
          memo: `Estimated payroll ${month} (no approved run yet)`,
          source: 'payrollEstimate',
          branchId: b,
          lines: [post(ACC.salaries, value, b), post(ACC.salariesPayable, -value, b)],
        }),
      )
    }
  }
  for (const a of db.people?.advances ?? []) {
    if (!a.approvedBy) continue
    const date = dubaiDate(Date.parse(a.createdAt))
    push(
      makeEntry({
        id: `je_adv_${a.id}`,
        number: `ADV-${a.id.slice(-6).toUpperCase()}`,
        date,
        memo: `Staff ${a.type} — ${a.employeeName}`,
        source: 'payroll',
        reference: { kind: 'advance', id: a.id, label: a.employeeName },
        branchId: null,
        lines: [post(ACC.advances, a.amount, null), post(ACC.bank, -a.amount, null)],
      }),
    )
  }

  /* Depreciation, month ends */
  const monthly = monthlyDepreciation()
  for (let m = start.slice(0, 7); monthEnd(m) <= today; m = addDays(`${m}-28`, 5).slice(0, 7)) {
    const end = monthEnd(m)
    if (end < start) continue
    push(
      makeEntry({
        id: `je_dpr_${m.replace('-', '')}`,
        number: `DPR-${m.replace('-', '')}`,
        date: end,
        memo: `Depreciation ${m}`,
        source: 'depreciation',
        branchId: null,
        lines: [
          post(ACC.depreciationExpense, monthly, null),
          post(ACC.depreciation, -monthly, null),
        ],
      }),
    )
  }

  /* Transfers between cash and bank accounts */
  for (const t of fin.transfers)
    push(
      makeEntry({
        id: `je_${t.id}`,
        number: t.number,
        date: t.date,
        memo: t.memo || 'Transfer',
        source: 'transfer',
        reference: { kind: 'transfer', id: t.id, label: t.number },
        branchId: t.branchId,
        createdAt: t.createdAt,
        createdBy: t.by,
        lines: [
          {
            accountId: t.toAccountId,
            debit: r2(t.amount),
            credit: 0,
            branchId: t.branchId,
            memo: '',
          },
          {
            accountId: t.fromAccountId,
            debit: 0,
            credit: r2(t.amount),
            branchId: t.branchId,
            memo: '',
          },
        ],
      }),
    )

  /* Opening balances (everything dated before the books start is folded in) */
  const openingDate = addDays(start, -1)
  const active = db.branches.filter((b) => b.status === 'active')
  for (const b of active)
    entries.push(
      makeEntry({
        id: `je_ob_${b.id}`,
        number: `OB-${code(b.id)}`,
        date: openingDate,
        memo: 'Opening cash float',
        source: 'opening',
        branchId: b.id,
        lines: [
          post(ACC.cash, OPENING.cashFloat, b.id),
          post(ACC.retained, -OPENING.cashFloat, b.id),
        ],
      })!,
    )
  const openingLines = [
    post(ACC.bank, OPENING.bank, null),
    post(ACC.equipment, OPENING.equipment, null),
    post(ACC.fitOut, OPENING.fitOut, null),
    post(ACC.depreciation, -monthly * OPENING.ageMonths, null),
    post(ACC.capital, -OPENING.capital, null),
    ...pre,
  ]
  const plug = openingLines.reduce((s, l) => s + (l ? toFils(l.debit) - toFils(l.credit) : 0), 0)
  openingLines.push(post(ACC.retained, -fromFils(plug), null))
  entries.push(
    makeEntry({
      id: 'je_ob_company',
      number: 'OB-HQ',
      date: openingDate,
      memo: 'Opening balances',
      source: 'opening',
      branchId: null,
      roundTo: ACC.retained,
      lines: openingLines,
    })!,
  )

  /* Manual entries and reversals */
  for (const j of fin.journals) entries.push(j)

  entries.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source] ||
      a.number.localeCompare(b.number),
  )
  return {
    today,
    startDate: start,
    entries,
    byId: new Map(entries.map((e) => [e.id, e])),
    facts,
    settlements,
  }
}

/* ─── Totals ────────────────────────────────────────────────────────────── */

export interface TotalsQuery {
  from?: string
  to?: string
  /** Lines of these branches only (company-level lines are left out); null = everything */
  branchIds?: readonly string[] | null
}

export function accountTotals(
  entries: readonly JournalEntry[],
  q: TotalsQuery,
): Map<string, AccountTotals> {
  const fils = new Map<string, { d: number; c: number }>()
  for (const e of entries) {
    if ((q.from && e.date < q.from) || (q.to && e.date > q.to)) continue
    for (const l of e.lines) {
      if (q.branchIds && (l.branchId === null || !q.branchIds.includes(l.branchId))) continue
      const cur = fils.get(l.accountId) ?? { d: 0, c: 0 }
      cur.d += toFils(l.debit)
      cur.c += toFils(l.credit)
      fils.set(l.accountId, cur)
    }
  }
  return new Map([...fils].map(([id, v]) => [id, { debit: fromFils(v.d), credit: fromFils(v.c) }]))
}

/** Account ids of an account and every account under it. */
export function withDescendants(
  accounts: readonly { id: string; parentId: string | null }[],
  id: string,
) {
  const ids = new Set([id])
  let grew = true
  while (grew) {
    grew = false
    for (const a of accounts)
      if (a.parentId && ids.has(a.parentId) && !ids.has(a.id)) {
        ids.add(a.id)
        grew = true
      }
  }
  return ids
}
