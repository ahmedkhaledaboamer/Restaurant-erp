/**
 * Financial statements from account totals. Pure functions: the mock API feeds them the
 * ledger, and the same code would work against a real general ledger.
 */
import type {
  Account,
  BalanceSheet,
  PnlReport,
  StatementPeriod,
  StatementRow,
  TrialBalance,
  TrialBalanceRow,
} from '../schemas/accounting.schema'
import { fromFils, signedBalance, toFils } from './journal'

export interface AccountTotals {
  debit: number
  credit: number
}
export type TotalsMap = ReadonlyMap<string, AccountTotals>

const ZERO: AccountTotals = { debit: 0, credit: 0 }
const add = (a: number, b: number) => fromFils(toFils(a) + toFils(b))

export const isCostOfSales = (a: Pick<Account, 'type' | 'code'>) =>
  a.type === 'expense' && a.code.startsWith('5')

/**
 * Builds the account tree of one statement section. Group rows sum their children; empty
 * accounts are dropped unless `keepEmpty`.
 */
export function sectionTree(
  accounts: readonly Account[],
  inSection: (a: Account) => boolean,
  totals: TotalsMap,
  compare: TotalsMap | null,
  root: { key: string; nameEn: string; nameAr: string },
  { keepEmpty = false }: { keepEmpty?: boolean } = {},
): StatementRow {
  const members = accounts.filter(inSection)
  const ids = new Set(members.map((a) => a.id))
  const childrenOf = (parentId: string | null) =>
    members
      .filter((a) =>
        parentId === null ? !a.parentId || !ids.has(a.parentId) : a.parentId === parentId,
      )
      .sort((a, b) => a.code.localeCompare(b.code))

  const build = (account: Account): StatementRow | null => {
    const kids = childrenOf(account.id)
      .map(build)
      .filter((r): r is StatementRow => r !== null)
    const own = totals.get(account.id) ?? ZERO
    const ownCompare = compare ? (compare.get(account.id) ?? ZERO) : null
    let amount = signedBalance(account.type, own.debit, own.credit)
    let cmp = ownCompare ? signedBalance(account.type, ownCompare.debit, ownCompare.credit) : null
    for (const k of kids) {
      amount = add(amount, k.amount)
      if (cmp !== null) cmp = add(cmp, k.compare ?? 0)
    }
    const empty = amount === 0 && (cmp ?? 0) === 0 && kids.length === 0
    if (empty && !keepEmpty) return null
    return {
      key: account.id,
      accountId: account.id,
      code: account.code,
      nameEn: account.nameEn,
      nameAr: account.nameAr,
      isGroup: account.isGroup || kids.length > 0,
      amount,
      compare: cmp,
      children: kids,
    }
  }

  let top = childrenOf(null)
    .map(build)
    .filter((r): r is StatementRow => r !== null)
  // A single heading (e.g. "4000 Revenue") under the section adds nothing: show its accounts
  if (top.length === 1 && top[0]!.children.length) top = top[0]!.children
  return {
    key: root.key,
    accountId: null,
    code: null,
    nameEn: root.nameEn,
    nameAr: root.nameAr,
    isGroup: true,
    amount: top.reduce((s, r) => add(s, r.amount), 0),
    compare: compare ? top.reduce((s, r) => add(s, r.compare ?? 0), 0) : null,
    children: top,
  }
}

const minus = (a: number, b: number) => fromFils(toFils(a) - toFils(b))
const minusNullable = (a: number | null, b: number | null) =>
  a === null || b === null ? null : minus(a, b)

export function buildPnl(
  accounts: readonly Account[],
  totals: TotalsMap,
  compare: TotalsMap | null,
  period: StatementPeriod,
  comparePeriod: StatementPeriod | null,
): PnlReport {
  const revenue = sectionTree(accounts, (a) => a.type === 'income', totals, compare, {
    key: 'revenue',
    nameEn: 'Revenue',
    nameAr: 'الإيرادات',
  })
  const costOfSales = sectionTree(accounts, isCostOfSales, totals, compare, {
    key: 'costOfSales',
    nameEn: 'Cost of sales',
    nameAr: 'تكلفة المبيعات',
  })
  const expenses = sectionTree(
    accounts,
    (a) => a.type === 'expense' && !isCostOfSales(a),
    totals,
    compare,
    { key: 'expenses', nameEn: 'Operating expenses', nameAr: 'المصروفات التشغيلية' },
  )
  const grossProfit = {
    amount: minus(revenue.amount, costOfSales.amount),
    compare: minusNullable(revenue.compare, costOfSales.compare),
  }
  const netProfit = {
    amount: minus(grossProfit.amount, expenses.amount),
    compare: minusNullable(grossProfit.compare, expenses.compare),
  }
  return { period, comparePeriod, revenue, costOfSales, grossProfit, expenses, netProfit }
}

/** Income − expenses: the earnings not yet closed to retained earnings. */
export function earnings(accounts: readonly Account[], totals: TotalsMap) {
  let fils = 0
  for (const a of accounts) {
    const t = totals.get(a.id)
    if (!t) continue
    if (a.type === 'income') fils += toFils(t.credit) - toFils(t.debit)
    if (a.type === 'expense') fils -= toFils(t.debit) - toFils(t.credit)
  }
  return fromFils(fils)
}

/** `totals` are cumulative up to `asOf` (and `compare` up to `compareAsOf`). */
export function buildBalanceSheet(
  accounts: readonly Account[],
  totals: TotalsMap,
  compare: TotalsMap | null,
  asOf: string,
  compareAsOf: string | null,
): BalanceSheet {
  const assets = sectionTree(accounts, (a) => a.type === 'asset', totals, compare, {
    key: 'assets',
    nameEn: 'Assets',
    nameAr: 'الأصول',
  })
  const liabilities = sectionTree(accounts, (a) => a.type === 'liability', totals, compare, {
    key: 'liabilities',
    nameEn: 'Liabilities',
    nameAr: 'الالتزامات',
  })
  const equityAccounts = sectionTree(accounts, (a) => a.type === 'equity', totals, compare, {
    key: 'equity',
    nameEn: 'Equity',
    nameAr: 'حقوق الملكية',
  })
  const current = earnings(accounts, totals)
  const currentCompare = compare ? earnings(accounts, compare) : null
  const earningsRow: StatementRow = {
    key: 'currentEarnings',
    accountId: null,
    code: null,
    nameEn: 'Earnings not yet closed',
    nameAr: 'أرباح غير مُقفلة',
    isGroup: false,
    amount: current,
    compare: currentCompare,
    children: [],
  }
  const equity: StatementRow = {
    ...equityAccounts,
    amount: add(equityAccounts.amount, current),
    compare: compare ? add(equityAccounts.compare ?? 0, currentCompare ?? 0) : null,
    children: [...equityAccounts.children, earningsRow],
  }
  return {
    asOf,
    compareAsOf,
    assets,
    liabilities,
    equity,
    difference: minus(assets.amount, add(liabilities.amount, equity.amount)),
  }
}

const net = (debit: number, credit: number) => {
  const fils = toFils(debit) - toFils(credit)
  return fils >= 0 ? { debit: fromFils(fils), credit: 0 } : { debit: 0, credit: fromFils(-fils) }
}

export function buildTrialBalance(
  accounts: readonly Account[],
  opening: TotalsMap,
  movement: TotalsMap,
  period: StatementPeriod,
): TrialBalance {
  const rows: TrialBalanceRow[] = []
  for (const a of [...accounts].sort((x, y) => x.code.localeCompare(y.code))) {
    if (a.isGroup) continue
    const o = opening.get(a.id) ?? ZERO
    const m = movement.get(a.id) ?? ZERO
    if (!o.debit && !o.credit && !m.debit && !m.credit) continue
    const open = net(o.debit, o.credit)
    const close = net(add(o.debit, m.debit), add(o.credit, m.credit))
    rows.push({
      accountId: a.id,
      code: a.code,
      nameEn: a.nameEn,
      nameAr: a.nameAr,
      type: a.type,
      openingDebit: open.debit,
      openingCredit: open.credit,
      debit: m.debit,
      credit: m.credit,
      closingDebit: close.debit,
      closingCredit: close.credit,
    })
  }
  const sum = (k: keyof TrialBalance['totals']) => rows.reduce((s, r) => add(s, r[k]), 0)
  return {
    period,
    rows,
    totals: {
      openingDebit: sum('openingDebit'),
      openingCredit: sum('openingCredit'),
      debit: sum('debit'),
      credit: sum('credit'),
      closingDebit: sum('closingDebit'),
      closingCredit: sum('closingCredit'),
    },
  }
}
