/**
 * Finance seed: three months of per-branch sales summaries (before the live order log starts),
 * expenses with recurring templates, shift cash deposits and VAT settings. Journal entries are
 * not stored — the mock server derives them from these documents and the other modules' data.
 */
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import type {
  Expense,
  ExpenseCategory,
  ExpenseMethod,
  PaidFrom,
  RecurringExpense,
} from '@/features/expenses/schemas/expense.schema'
import { splitVat } from '@/features/expenses/schemas/expense.schema'
import { AGGREGATORS, POS_ORDER_TYPES, type Order } from '@/features/orders/schemas/order.schema'
import type { Branch, RestaurantProfile } from '@/features/settings/schemas/settings.schema'
import type { BackOfficeDb } from '../back-office/types'
import { accountId, ACC, createChart } from '../finance/accounts'
import {
  addDays,
  boBranchId,
  collectFacts,
  countsAsSale,
  dayStartMs,
  dubaiDate,
  fbNetOf,
  menuKeys,
  r2,
  weekdayOf,
} from '../finance/facts'
import type { DepositRec, FinanceDb, SalesDayRec } from '../finance/types'
import type { OpsDb } from '../ops/types'
import { seededRandom } from '../utils'

/** Monday = 0 */
const WEEKDAY_FACTOR = [0.85, 0.88, 0.92, 1.15, 1.25, 1.2, 0.95]
export const HISTORY_DAYS = 92

interface FinanceInput {
  now: number
  branches: Branch[]
  items: MenuItem[]
  orders: Order[]
  ops: OpsDb
  bo: BackOfficeDb
  profile: RestaurantProfile
  userIds: string[]
}

interface BranchProfile {
  realDays: string[]
  gross: number
  orders: number
  guests: number
  discount: number
  service: number
  delivery: number
  tips: number
  refunds: number
  voids: number
  prep: number
  prepItems: number
  /** share of orders / of the total per channel */
  chOrders: number[]
  chTotal: number[]
  /** share of the aggregator total per platform, and of its orders */
  agTotal: number[]
  agOrders: number[]
  /** share of the non-aggregator total: cash, card, online */
  pay: number[]
  hours: number[]
}

const norm = (xs: number[]) => {
  const sum = xs.reduce((s, v) => s + v, 0)
  return sum > 0 ? xs.map((v) => v / sum) : xs.map(() => 1 / xs.length)
}

/**
 * Dubai-time trading curve for the synthetic history: lunch and dinner peaks, closed overnight.
 * The live orders cannot be used for this: their service windows follow the moment the demo
 * was seeded, not the restaurant's opening hours.
 */
const SERVICE_HOURS = [
  0.5, 0.15, 0, 0, 0, 0, 0, 0, 0.2, 0.45, 0.6, 0.9, 1.6, 2, 1.7, 0.9, 0.7, 0.8, 1.2, 1.9, 2.2, 2,
  1.4, 0.9,
]

/** A branch's share of the day's sales per Dubai hour, with a little branch-specific variety. */
function serviceCurve(branchId: string): number[] {
  const rand = seededRandom(`hours|${branchId}`)
  return norm(SERVICE_HOURS.map((w) => w * (0.85 + 0.3 * rand()))).map(
    (v) => Math.round(v * 1e4) / 1e4,
  )
}

/** The quarter the books start in (calendar quarters) is already filed when it has ended. */
function filedBefore(startDate: string, today: string): Record<string, string> {
  const year = startDate.slice(0, 4)
  const first = Math.floor((Number(startDate.slice(5, 7)) - 1) / 3) * 3 + 1
  const from = `${year}-${String(first).padStart(2, '0')}`
  const to = `${year}-${String(first + 2).padStart(2, '0')}`
  const end = addDays(`${addDays(`${to}-28`, 5).slice(0, 7)}-01`, -1)
  const filedOn = addDays(end, 24)
  return filedOn < today ? { [`${from}_${to}`]: filedOn } : {}
}

export function createFinance(input: FinanceInput): FinanceDb {
  const { now, branches, items, orders, ops, bo, profile } = input
  const rand = seededRandom('apex-finance')
  const between = (min: number, max: number) => min + (max - min) * rand()
  const today = dubaiDate(now)
  const startDate = addDays(today, -HISTORY_DAYS)
  const vatRate = profile.vatPercent
  const active = branches.filter((b) => b.status === 'active')
  const by = (id: string) => (input.userIds.includes(id) ? id : (input.userIds[0] ?? 'system'))
  const accountant = by('usr_accountant')
  const manager = by('usr_manager')

  /* ─── Branch profiles from the live orders ──────────────────────────── */
  const sales = orders.filter(countsAsSale)
  const perDay = new Map<string, number>()
  for (const o of sales) {
    const key = `${o.branchId}|${dubaiDate(Date.parse(o.createdAt))}`
    perDay.set(key, (perDay.get(key) ?? 0) + 1)
  }
  const isReal = (branchId: string, date: string) =>
    date >= today || (perDay.get(`${branchId}|${date}`) ?? 0) >= 10

  const src = { orders, history: [], hours: {}, items, bo, vatRate }
  const profiles = new Map<string, BranchProfile>()
  for (const b of active) {
    const realDays = [...perDay.keys()]
      .filter((k) => k.startsWith(`${b.id}|`))
      .map((k) => k.slice(b.id.length + 1))
      .filter((d) => d < today && isReal(b.id, d))
      .sort()
    if (!realDays.length) continue
    const facts = collectFacts(src, {
      from: realDays[0]!,
      to: addDays(today, -1),
      branchIds: [b.id],
    }).filter((f) => realDays.includes(f.date))
    const sum = (pick: (f: (typeof facts)[number]) => number) =>
      facts.reduce((s, f) => s + pick(f), 0)
    const gross = sum((f) => f.gross)
    const total = sum((f) => f.total)
    const agTotalSum = sum((f) => f.payments.aggregator)
    const days = facts.length || 1
    const itemsCount = facts.reduce(
      (s, f) => s + [...f.items.values()].reduce((a, i) => a + i.qty, 0),
      0,
    )
    profiles.set(b.id, {
      realDays,
      gross: gross / days,
      orders: sum((f) => f.orders) / days,
      guests:
        sum((f) => f.guests) /
        Math.max(
          1,
          sum((f) => f.orders),
        ),
      discount: sum((f) => f.discounts) / gross,
      service: sum((f) => f.serviceCharge) / gross,
      delivery: sum((f) => f.deliveryFees) / gross,
      tips: sum((f) => f.tips) / total,
      refunds: sum((f) => f.refunds) / total,
      voids: sum((f) => f.voids) / gross,
      prep:
        sum((f) => f.prepSum) /
        Math.max(
          1,
          sum((f) => f.prepCount),
        ),
      prepItems:
        (itemsCount || sum((f) => f.orders) * 2.4) /
        Math.max(
          1,
          sum((f) => f.orders),
        ),
      chOrders: norm(POS_ORDER_TYPES.map((t) => sum((f) => f.channels[t].orders))),
      chTotal: norm(POS_ORDER_TYPES.map((t) => sum((f) => f.channels[t].total))),
      agTotal: norm(AGGREGATORS.map((a) => sum((f) => f.aggregators[a].total))),
      agOrders: norm(AGGREGATORS.map((a) => sum((f) => f.aggregators[a].orders))),
      pay: norm([
        sum((f) => f.payments.cash),
        sum((f) => f.payments.card),
        sum((f) => f.payments.online),
      ]),
      hours: serviceCurve(b.id),
    })
    void agTotalSum
  }

  /* ─── Sales history ─────────────────────────────────────────────────── */
  const boBranch = boBranchId(bo)
  const keyPrice = new Map(menuKeys(items).map((k) => [k.key, k.price]))
  const boGross = (date: string) => {
    const day = bo.sales.days[date]
    if (!day) return null
    let g = 0
    bo.sales.keys.forEach((key, i) => (g += (day[i] ?? 0) * (keyPrice.get(key) ?? 0)))
    return g
  }
  const history: SalesDayRec[] = []
  for (const b of active) {
    const p = profiles.get(b.id)
    if (!p) continue
    // Back-office portions drive the branch it covers; keep them on the live level
    let boScale = 1
    if (b.id === boBranch) {
      const real = p.realDays.map((d) => [d, boGross(d)] as const).filter(([, g]) => g)
      const boSum = real.reduce((s, [, g]) => s + g!, 0)
      if (boSum > 0) boScale = Math.min(2, Math.max(0.5, (p.gross * real.length) / boSum))
    }
    const realFactor =
      p.realDays.reduce((s, d) => s + WEEKDAY_FACTOR[weekdayOf(d)]!, 0) / p.realDays.length
    const base = p.gross / realFactor
    for (let date = startDate; date < today; date = addDays(date, 1)) {
      if (isReal(b.id, date)) continue
      const age = (dayStartMs(today) - dayStartMs(date)) / 86_400_000
      const fromBo = b.id === boBranch ? boGross(date) : null
      const gs = r2(
        fromBo != null
          ? fromBo * boScale
          : base * WEEKDAY_FACTOR[weekdayOf(date)]! * between(0.92, 1.08) * (1 - age * 0.0007),
      )
      if (gs <= 0) continue
      const o = Math.max(1, Math.round((gs / p.gross) * p.orders * between(0.96, 1.04)))
      const ds = r2(gs * p.discount * between(0.7, 1.3))
      const sc = r2(gs * p.service * between(0.95, 1.05))
      const df = r2(gs * p.delivery * between(0.9, 1.1))
      const t = r2(gs - ds + sc + df)
      const v = r2((t * vatRate) / (100 + vatRate))
      const rf = rand() < 0.25 ? r2(Math.min(t * 0.03, between(25, 180))) : 0
      const tp = r2(t * p.tips * between(0.8, 1.2))
      const vd = r2(gs * p.voids * between(0.5, 1.5))
      const chOrders = p.chOrders.map((share) => Math.round(o * share))
      const chTotal = p.chTotal.map((share) => r2(t * share))
      const agIndex = POS_ORDER_TYPES.indexOf('aggregator')
      const agSum = chTotal[agIndex] ?? 0
      const agTotals = p.agTotal.map((share) => r2(agSum * share))
      const agOrders = p.agOrders.map((share) => Math.round((chOrders[agIndex] ?? 0) * share))
      const direct = t - agTotals.reduce((s, v2) => s + v2, 0)
      const cash = r2(direct * p.pay[0]!)
      const online = r2(direct * p.pay[2]!)
      history.push({
        d: date,
        b: b.id,
        o,
        g: Math.round(o * p.guests),
        gs,
        ds,
        sc,
        df,
        t,
        v,
        rf,
        tp,
        vd,
        ch: chOrders.flatMap((n, i) => [n, chTotal[i]!]),
        ag: agOrders.flatMap((n, i) => [n, agTotals[i]!]),
        pm: [cash, r2(direct - cash - online), online],
        pt: Math.round(p.prep * between(0.9, 1.12) * 10) / 10,
        pc: Math.round(o * p.prepItems),
      })
    }
  }
  const hours = Object.fromEntries([...profiles].map(([id, p]) => [id, p.hours]))

  /* ─── Expenses and recurring templates ──────────────────────────────── */
  const expenses: Expense[] = []
  const recurring: RecurringExpense[] = []
  let expenseNo = 0
  const add = (e: {
    branchId: string
    category: ExpenseCategory
    description: string
    vendor: string
    amount: number
    vatRate?: number
    method: ExpenseMethod
    paidFrom: PaidFrom
    date: string
    recurringId?: string | null
    by?: string
  }) => {
    if (e.date < startDate || e.date >= today) return
    const rate = e.vatRate ?? vatRate
    const split = splitVat(e.amount, rate, false)
    expenseNo += 1
    expenses.push({
      id: `exp_${expenseNo.toString(36).padStart(4, '0')}`,
      number: `EXP-${e.date.slice(0, 4)}-${String(expenseNo).padStart(4, '0')}`,
      branchId: e.branchId,
      category: e.category,
      description: e.description,
      vendor: e.vendor,
      amount: split.amount,
      vatRate: rate,
      vat: split.vat,
      total: split.total,
      method: e.method,
      paidFrom: e.paidFrom,
      date: e.date,
      receipt: null,
      note: '',
      recurringId: e.recurringId ?? null,
      createdBy: e.by ?? (e.paidFrom === 'cashDrawer' ? manager : accountant),
      createdAt: new Date(dayStartMs(e.date) + between(9, 17) * 3_600_000).toISOString(),
    })
  }

  const SIZE: Record<string, number> = {}
  active.forEach((b, i) => (SIZE[b.id] = i === 0 ? 1 : 0.45))
  const months: string[] = []
  for (
    let d = `${startDate.slice(0, 7)}-01`;
    d <= today;
    d = addDays(`${d.slice(0, 7)}-28`, 5).slice(0, 7) + '-01'
  )
    months.push(d.slice(0, 7))
  const rentByBranch = [38_000, 15_000, 14_000]
  const landlord = [
    'Boulevard Plaza Properties LLC',
    'Marina Walk Real Estate LLC',
    'The Walk JBR Leasing LLC',
  ]

  active.forEach((b, bi) => {
    const scale = SIZE[b.id]!
    const templates: Omit<RecurringExpense, 'id' | 'nextDate' | 'createdAt' | 'branchId'>[] = [
      {
        category: 'rent',
        description: 'Monthly shop rent',
        vendor: landlord[bi] ?? 'Landlord',
        amount: rentByBranch[bi] ?? 15_000,
        vatRate,
        method: 'bankTransfer',
        paidFrom: 'bank',
        dayOfMonth: 1,
        active: true,
      },
      {
        category: 'utilities',
        description: 'Electricity and water (DEWA)',
        vendor: 'DEWA',
        amount: bi === 0 ? 9_500 : 4_500,
        vatRate,
        method: 'bankTransfer',
        paidFrom: 'bank',
        dayOfMonth: 12,
        active: true,
      },
      {
        category: 'telecom',
        description: 'Internet, phone lines and POS SIMs',
        vendor: bi === 1 ? 'Etisalat by e&' : 'du',
        amount: bi === 0 ? 1_150 : 690,
        vatRate,
        method: 'card',
        paidFrom: 'bank',
        dayOfMonth: 5,
        active: true,
      },
      {
        category: 'cleaning',
        description: 'Pest control contract',
        vendor: 'PestShield Services LLC',
        amount: bi === 0 ? 850 : 520,
        vatRate,
        method: 'bankTransfer',
        paidFrom: 'bank',
        dayOfMonth: 20,
        active: true,
      },
    ]
    for (const tpl of templates) {
      const id = `rec_${b.code.toLowerCase().replace('-', '')}_${tpl.category}`
      let next = ''
      for (const m of months) {
        const date = `${m}-${String(tpl.dayOfMonth).padStart(2, '0')}`
        // One bill is left for the demo's "Generate due expenses"
        const skip =
          bi === active.length - 1 && tpl.category === 'utilities' && m === today.slice(0, 7)
        if (date < today && !skip) {
          const amount =
            tpl.category === 'utilities' ? r2(tpl.amount * between(0.88, 1.12)) : tpl.amount
          add({ ...tpl, amount, branchId: b.id, date, recurringId: id })
        } else if (!next) next = date
      }
      recurring.push({
        ...tpl,
        id,
        branchId: b.id,
        nextDate:
          next ||
          `${addDays(`${months.at(-1)}-28`, 5).slice(0, 7)}-${String(tpl.dayOfMonth).padStart(2, '0')}`,
        createdAt: new Date(dayStartMs(startDate) - 30 * 86_400_000).toISOString(),
      })
    }

    for (const m of months) {
      add({
        branchId: b.id,
        category: 'marketing',
        description: rand() < 0.5 ? 'Instagram and Facebook ads' : 'Google search ads',
        vendor: rand() < 0.5 ? 'Meta Platforms Ireland' : 'Google Ireland',
        amount: r2((bi === 0 ? 6_000 : 2_500) * between(0.85, 1.15)),
        vatRate: 0,
        method: 'card',
        paidFrom: 'bank',
        date: `${m}-${String(Math.floor(between(3, 9))).padStart(2, '0')}`,
      })
      const repairs = Math.floor(between(1, 3.6))
      for (let i = 0; i < repairs; i++)
        add({
          branchId: b.id,
          category: 'maintenance',
          description: [
            'Fryer service',
            'AC filter cleaning',
            'Walk-in chiller repair',
            'Plumbing — dishwash area',
            'Hood duct cleaning',
            'POS printer repair',
          ][Math.floor(rand() * 6)]!,
          vendor: ['CoolTech HVAC LLC', 'Kitchen Pro Maintenance', 'Gulf Fix Technical Services'][
            Math.floor(rand() * 3)
          ]!,
          amount: r2(between(250, 2_800) * (0.6 + 0.4 * scale)),
          method: rand() < 0.4 ? 'cash' : 'card',
          paidFrom: rand() < 0.4 ? 'cashDrawer' : 'bank',
          date: `${m}-${String(Math.floor(between(1, 28.99))).padStart(2, '0')}`,
        })
      const sundries = Math.floor(between(1, 2.9))
      for (let i = 0; i < sundries; i++)
        add({
          branchId: b.id,
          category: 'other',
          description: [
            'Stationery and printer rolls',
            'Staff parking cards',
            'Flowers for the dining room',
            'Courier charges',
            'Uniform alterations',
          ][Math.floor(rand() * 5)]!,
          vendor: ['Al Noor Stationery', 'RTA', 'Bloom Florist', 'Aramex', 'City Tailors'][
            Math.floor(rand() * 5)
          ]!,
          amount: r2(between(60, 600)),
          method: 'cash',
          paidFrom: 'cashDrawer',
          date: `${m}-${String(Math.floor(between(1, 28.99))).padStart(2, '0')}`,
        })
    }
    for (let d = startDate; d < today; d = addDays(d, 1)) {
      const wd = weekdayOf(d)
      if (wd === 0)
        add({
          branchId: b.id,
          category: 'gas',
          description: 'LPG cylinders refill',
          vendor: 'Al Wasl Gas Supply',
          amount: r2((bi === 0 ? 900 : 450) * between(0.9, 1.1)),
          method: 'cash',
          paidFrom: 'cashDrawer',
          date: d,
        })
      if (wd === 3 && Math.round(dayStartMs(d) / 86_400_000 / 7) % 2 === 0)
        add({
          branchId: b.id,
          category: 'cleaning',
          description: 'Deep cleaning — kitchen and dining',
          vendor: 'Sparkle Facility Services',
          amount: bi === 0 ? 1_200 : 700,
          method: 'bankTransfer',
          paidFrom: 'bank',
          date: d,
        })
    }
  })

  /* Branches the back office does not cover buy their food directly (weekly supplier bills) */
  const allFacts = collectFacts(
    { ...src, history, hours },
    {
      from: startDate,
      to: addDays(today, -1),
      branchIds: active.map((b) => b.id).filter((id) => id !== boBranch),
    },
  )
  const weekly = new Map<string, number>()
  for (const f of allFacts) {
    const monday = addDays(f.date, -weekdayOf(f.date))
    const key = `${f.branchId}|${monday}`
    weekly.set(key, (weekly.get(key) ?? 0) + fbNetOf(f, vatRate))
  }
  for (const [key, net] of weekly) {
    const [branchId, monday] = key.split('|') as [string, string]
    add({
      branchId,
      category: 'supplies',
      description: 'Food and beverage supplies (weekly)',
      vendor: rand() < 0.6 ? 'Al Khaleej Food Trading' : 'Fresh Fields Produce LLC',
      amount: r2(net * between(0.27, 0.32)),
      method: 'bankTransfer',
      paidFrom: 'bank',
      date: addDays(monday, 6) < today ? addDays(monday, 6) : addDays(today, -1),
    })
  }
  expenses.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  expenses.forEach((e, i) => {
    e.number = `EXP-${e.date.slice(0, 4)}-${String(i + 1).padStart(4, '0')}`
  })

  /* ─── Shift cash deposits (all but the latest closed shifts) ─────────── */
  const deposits: DepositRec[] = []
  const closed = ops.shifts
    .filter(
      (s) => s.status === 'closed' && s.closedAt && Date.parse(s.closedAt) < now - 20 * 3_600_000,
    )
    .sort((a, b) => (a.closedAt ?? '').localeCompare(b.closedAt ?? ''))
  closed.forEach((s, i) => {
    const amount = r2((s.countedCash ?? 0) - s.openingCash)
    if (amount <= 0) return
    const at = Date.parse(s.closedAt!) + 14 * 3_600_000
    deposits.push({
      id: `dep_${i + 1}`,
      number: `DEP-${String(i + 1).padStart(4, '0')}`,
      date: dubaiDate(at),
      branchId: s.branchId,
      shiftIds: [s.id],
      accountId: accountId(ACC.bank),
      amount,
      reference: `Slip ${Math.floor(between(400000, 999999))}`,
      by: manager,
      createdAt: new Date(at).toISOString(),
    })
  })

  return {
    startDate,
    history,
    hours,
    accounts: createChart(),
    journals: [],
    expenses,
    recurring,
    deposits,
    transfers: [],
    settlements: [],
    vat: { periodicity: 'quarterly', firstMonth: 1, filed: filedBefore(startDate, today) },
    commission: { talabat: 0.25, deliveroo: 0.28, careem: 0.22, noon: 0.2 },
    fees: { card: 0.02, online: 0.029 },
    seq: { expense: expenses.length, journal: 0, deposit: deposits.length, transfer: 0 },
  }
}
