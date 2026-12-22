/** Read models for the finance API: account balances, journals, statements, cash and expenses. */
import type {
  Account,
  AccountRow,
  BalanceSheet,
  CashAccountRow,
  CashBankOverview,
  CompareTo,
  JournalDetail,
  JournalEntry,
  JournalRow,
  LedgerLine,
  LedgerPage,
  PnlReport,
  TrialBalance,
  UndepositedShift,
} from '@/features/accounting/schemas/accounting.schema'
import { fromFils, journalTotals, signedBalance, toFils } from '@/features/accounting/lib/journal'
import {
  buildBalanceSheet,
  buildPnl,
  buildTrialBalance,
} from '@/features/accounting/lib/statements'
import type { ExpenseCategory, ExpenseSummary } from '@/features/expenses/schemas/expense.schema'
import { EXPENSE_CATEGORIES } from '@/features/expenses/schemas/expense.schema'
import type { MockDb } from '../db'
import { addDays, daysBetween, r2 } from './facts'
import { accountTotals, getLedger, withDescendants } from './ledger'

type Scope = readonly string[] | null

/* ─── Accounts ──────────────────────────────────────────────────────────── */

export function accountRows(db: MockDb, asOf: string, branchIds: Scope): AccountRow[] {
  const { entries } = getLedger(db)
  const totals = accountTotals(entries, { to: asOf, branchIds })
  const posted = new Set<string>()
  for (const e of entries) for (const l of e.lines) posted.add(l.accountId)
  const accounts = db.fin.accounts
  const children = new Map<string | null, Account[]>()
  for (const a of accounts) {
    const key = a.parentId && accounts.some((p) => p.id === a.parentId) ? a.parentId : null
    children.set(key, [...(children.get(key) ?? []), a])
  }
  const rows: AccountRow[] = []
  const walk = (parentId: string | null, depth: number): number => {
    let sum = 0
    for (const a of (children.get(parentId) ?? []).sort((x, y) => x.code.localeCompare(y.code))) {
      const index = rows.length
      const own = totals.get(a.id)
      const ownBalance = own ? signedBalance(a.type, own.debit, own.credit) : 0
      rows.push({ ...a, depth, balance: ownBalance, used: posted.has(a.id) || children.has(a.id) })
      const kids = walk(a.id, depth + 1)
      rows[index]!.balance = fromFils(toFils(ownBalance) + toFils(kids))
      // Children of another type would not add up; group totals stay within one type
      sum = fromFils(toFils(sum) + toFils(rows[index]!.balance))
    }
    return sum
  }
  walk(null, 0)
  return rows
}

/* ─── Journals ──────────────────────────────────────────────────────────── */

export function entriesInScope(db: MockDb, branchIds: Scope): JournalEntry[] {
  const { entries } = getLedger(db)
  if (!branchIds) return entries
  return entries.filter((e) => e.branchId !== null && branchIds.includes(e.branchId))
}

export function journalRow(e: JournalEntry): JournalRow {
  const { lines, ...rest } = e
  return { ...rest, total: journalTotals(lines).debit, lineCount: lines.length }
}

export function journalDetail(db: MockDb, e: JournalEntry): JournalDetail {
  const byId = new Map(db.fin.accounts.map((a) => [a.id, a]))
  const accounts: JournalDetail['accounts'] = {}
  for (const l of e.lines) {
    const a = byId.get(l.accountId)
    accounts[l.accountId] = {
      code: a?.code ?? '?',
      nameEn: a?.nameEn ?? l.accountId,
      nameAr: a?.nameAr ?? l.accountId,
    }
  }
  return { ...e, total: journalTotals(e.lines).debit, accounts }
}

/* ─── Cash and bank ─────────────────────────────────────────────────────── */

export function depositedShiftIds(db: MockDb) {
  return new Set(db.fin.deposits.flatMap((d) => d.shiftIds))
}

export function undepositedShifts(db: MockDb, branchIds: Scope): UndepositedShift[] {
  const done = depositedShiftIds(db)
  return db.ops.shifts
    .filter(
      (s) =>
        s.status === 'closed' &&
        s.closedAt &&
        !done.has(s.id) &&
        (!branchIds || branchIds.includes(s.branchId)),
    )
    .map((s) => ({
      shiftId: s.id,
      number: s.number,
      branchId: s.branchId,
      cashierName: s.cashier.name,
      closedAt: s.closedAt!,
      amount: r2((s.countedCash ?? s.expectedCash ?? 0) - s.openingCash),
    }))
    .filter((s) => s.amount > 0)
    .sort((a, b) => b.closedAt.localeCompare(a.closedAt))
}

export function cashBank(db: MockDb, branchIds: Scope): CashBankOverview {
  const { entries, today } = getLedger(db)
  const last = new Map<string, string>()
  const perBranch = new Map<string, Map<string, number>>()
  for (const e of entries)
    for (const l of e.lines) {
      last.set(l.accountId, e.date)
      if (l.branchId) {
        const m = perBranch.get(l.accountId) ?? new Map<string, number>()
        m.set(l.branchId, (m.get(l.branchId) ?? 0) + toFils(l.debit) - toFils(l.credit))
        perBranch.set(l.accountId, m)
      }
    }
  const totals = accountTotals(entries, { to: today, branchIds })
  const accounts: CashAccountRow[] = db.fin.accounts
    .filter((a) => a.cashKind && !a.isGroup && a.active)
    .map((a) => {
      const t = totals.get(a.id)
      return {
        accountId: a.id,
        code: a.code,
        nameEn: a.nameEn,
        nameAr: a.nameAr,
        cashKind: a.cashKind!,
        balance: t ? signedBalance(a.type, t.debit, t.credit) : 0,
        byBranch:
          a.cashKind === 'cash'
            ? [...(perBranch.get(a.id) ?? new Map<string, number>())]
                .filter(([b]) => !branchIds || branchIds.includes(b))
                .map(([branchId, fils]) => ({ branchId, balance: fromFils(fils) }))
            : [],
        lastMovement: last.get(a.id) ?? null,
      }
    })
    .sort((a, b) => a.code.localeCompare(b.code))
  return { accounts, undeposited: undepositedShifts(db, branchIds) }
}

/* ─── Statements ────────────────────────────────────────────────────────── */

export function comparePeriodOf(from: string, to: string, compare: CompareTo) {
  if (compare === 'none') return null
  if (compare === 'lastYear') return { from: addDays(from, -364), to: addDays(to, -364) }
  const days = daysBetween(from, to)
  return { from: addDays(from, -days), to: addDays(from, -1) }
}

export function pnl(
  db: MockDb,
  from: string,
  to: string,
  branchIds: Scope,
  compare: CompareTo,
): PnlReport {
  const { entries } = getLedger(db)
  const cmp = comparePeriodOf(from, to, compare)
  return buildPnl(
    db.fin.accounts,
    accountTotals(entries, { from, to, branchIds }),
    cmp ? accountTotals(entries, { ...cmp, branchIds }) : null,
    { from, to },
    cmp,
  )
}

export function balanceSheet(db: MockDb, asOf: string, compare: CompareTo): BalanceSheet {
  const { entries } = getLedger(db)
  const compareAsOf =
    compare === 'none'
      ? null
      : compare === 'lastYear'
        ? addDays(asOf, -364)
        : addDays(`${asOf.slice(0, 7)}-01`, -1)
  return buildBalanceSheet(
    db.fin.accounts,
    accountTotals(entries, { to: asOf }),
    compareAsOf ? accountTotals(entries, { to: compareAsOf }) : null,
    asOf,
    compareAsOf,
  )
}

export function trialBalance(db: MockDb, from: string, to: string, branchIds: Scope): TrialBalance {
  const { entries } = getLedger(db)
  return buildTrialBalance(
    db.fin.accounts,
    accountTotals(entries, { to: addDays(from, -1), branchIds }),
    accountTotals(entries, { from, to, branchIds }),
    { from, to },
  )
}

export function ledgerPage(
  db: MockDb,
  account: Account,
  q: { from: string; to: string; branchIds: Scope; page: number; pageSize: number },
): LedgerPage {
  const { entries } = getLedger(db)
  const ids = withDescendants(db.fin.accounts, account.id)
  const inScope = (b: string | null) => !q.branchIds || (b !== null && q.branchIds.includes(b))
  let opening = 0
  const lines: LedgerLine[] = []
  let running = 0
  let debit = 0
  let credit = 0
  for (const e of entries) {
    if (e.date > q.to) break
    e.lines.forEach((l, i) => {
      if (!ids.has(l.accountId) || !inScope(l.branchId)) return
      const delta = toFils(signedBalance(account.type, l.debit, l.credit))
      if (e.date < q.from) {
        opening += delta
        return
      }
      if (!lines.length) running = opening
      running += delta
      debit += toFils(l.debit)
      credit += toFils(l.credit)
      lines.push({
        id: `${e.id}:${i}`,
        entryId: e.id,
        number: e.number,
        date: e.date,
        source: e.source,
        memo: l.memo || e.memo,
        branchId: l.branchId,
        debit: l.debit,
        credit: l.credit,
        balance: fromFils(running),
      })
    })
  }
  const total = lines.length
  const pageCount = Math.max(1, Math.ceil(total / q.pageSize))
  const page = Math.min(Math.max(q.page, 1), pageCount)
  return {
    data: lines.slice((page - 1) * q.pageSize, page * q.pageSize),
    meta: { total, page, pageSize: q.pageSize, pageCount },
    account: {
      id: account.id,
      code: account.code,
      nameEn: account.nameEn,
      nameAr: account.nameAr,
      type: account.type,
    },
    opening: fromFils(opening),
    closing: fromFils(lines.length ? running : opening),
    totalDebit: fromFils(debit),
    totalCredit: fromFils(credit),
  }
}

/* ─── Expenses ──────────────────────────────────────────────────────────── */

export function expenseSummary(
  db: MockDb,
  from: string,
  to: string,
  branchIds: Scope,
): ExpenseSummary {
  const list = db.fin.expenses.filter(
    (e) => e.date >= from && e.date <= to && (!branchIds || branchIds.includes(e.branchId)),
  )
  const byCat = new Map<ExpenseCategory, { amount: number; count: number }>()
  const byMonth = new Map<string, number>()
  let amount = 0
  let vat = 0
  let total = 0
  for (const e of list) {
    const c = byCat.get(e.category) ?? { amount: 0, count: 0 }
    c.amount += e.amount
    c.count += 1
    byCat.set(e.category, c)
    byMonth.set(e.date.slice(0, 7), (byMonth.get(e.date.slice(0, 7)) ?? 0) + e.amount)
    amount += e.amount
    vat += e.vat
    total += e.total
  }
  const { today } = getLedger(db)
  return {
    period: { from, to },
    count: list.length,
    amount: r2(amount),
    vat: r2(vat),
    total: r2(total),
    byCategory: EXPENSE_CATEGORIES.filter((c) => byCat.has(c))
      .map((category) => {
        const v = byCat.get(category)!
        return {
          category,
          amount: r2(v.amount),
          count: v.count,
          share: amount ? Math.round((v.amount / amount) * 10_000) / 100 : 0,
        }
      })
      .sort((a, b) => b.amount - a.amount),
    byMonth: [...byMonth]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, v]) => ({ month, amount: r2(v) })),
    dueRecurring: db.fin.recurring.filter(
      (r) => r.active && r.nextDate <= today && (!branchIds || branchIds.includes(r.branchId)),
    ).length,
  }
}
