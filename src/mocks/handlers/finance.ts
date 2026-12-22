import { http, HttpResponse } from 'msw'
import type { z } from 'zod'
import {
  accountFormSchema,
  COMPARE_TO,
  type CompareTo,
  depositFormSchema,
  type JournalEntry,
  journalFormSchema,
  settlementReceiveSchema,
  transferFormSchema,
} from '@/features/accounting/schemas/accounting.schema'
import { journalTotals } from '@/features/accounting/lib/journal'
import {
  type Expense,
  expenseFormSchema,
  type ExpenseRow,
  type RecurringExpense,
  recurringFormSchema,
  splitVat,
} from '@/features/expenses/schemas/expense.schema'
import { buildVatSummary } from '@/features/vat/lib/vat-summary'
import {
  vatSettingsSchema,
  type VatDocument,
  type VatSettings,
} from '@/features/vat/schemas/vat.schema'
import { db, persist, type UserRecord } from '../db'
import { addDays, dubaiDate, r2 } from '../finance/facts'
import { getLedger } from '../finance/ledger'
import { branchScope, dateRange, requireDate } from '../finance/scope'
import { periodOf, vatDocuments, vatPeriods } from '../finance/vat'
import {
  accountRows,
  balanceSheet,
  cashBank,
  depositedShiftIds,
  entriesInScope,
  expenseSummary,
  journalDetail,
  journalRow,
  ledgerPage,
  pnl,
  trialBalance,
} from '../finance/views'
import { applyListQuery, audit, diff, fail, requirePermission, simulate } from '../utils'

const api = (path: string) => `*/api${path}`

function parse<S extends z.ZodTypeAny>(schema: S, body: unknown): z.output<S> {
  const result = schema.safeParse(body)
  if (result.success) return result.data as z.output<S>
  const fieldErrors: Record<string, string> = {}
  for (const issue of result.error.issues)
    fieldErrors[issue.path.join('.') || 'form'] ??= issue.message
  throw fail(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', fieldErrors)
}

const invalid = (field: string, message: string) =>
  fail(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', { [field]: message })

const today = () => dubaiDate(Date.now())
const next = (key: string) => (db.fin.seq[key] = (db.fin.seq[key] ?? 0) + 1)
const scopeOf = (user: UserRecord, url: URL) => branchScope(user, url.searchParams.get('branchId'))
const compareOf = (url: URL): CompareTo => {
  const v = url.searchParams.get('compare') as CompareTo | null
  return v && COMPARE_TO.includes(v) ? v : 'none'
}
const userName = (id: string | null) => db.users.find((u) => u.id === id)?.name ?? ''

function requireBranch(user: UserRecord, branchId: string, field = 'branchId') {
  const branch = db.branches.find((b) => b.id === branchId)
  if (!branch || !user.branchIds.includes(branchId)) throw invalid(field, 'validation.required')
  return branch
}

/** Documents dated in a filed VAT return cannot change. */
function assertOpenPeriod(date: string) {
  const { periodicity, firstMonth, filed } = db.fin.vat
  const p = periodOf(date, periodicity, firstMonth)
  if (filed[p.key])
    throw fail(409, 'PERIOD_FILED', 'This date falls in a VAT return that was already filed.')
}

function assertBooksOpen(date: string) {
  if (date < db.fin.startDate) throw invalid('date', 'validation.beforeBooks')
}

/* ─── Expenses ──────────────────────────────────────────────────────────── */

const expenseRow = (e: Expense): ExpenseRow => ({ ...e, createdByName: userName(e.createdBy) })

function findExpense(id: string) {
  const e = db.fin.expenses.find((x) => x.id === id)
  if (!e) throw fail(404, 'NOT_FOUND', 'Expense not found.')
  return e
}

function buildExpense(user: UserRecord, body: unknown, base?: Expense): Expense {
  const v = parse(expenseFormSchema, body)
  requireBranch(user, v.branchId)
  requireDate(v.date)
  assertBooksOpen(v.date)
  if (v.date > today()) throw invalid('date', 'validation.notFuture')
  assertOpenPeriod(v.date)
  const split = splitVat(v.amount, v.vatRate, v.amountIncludesVat)
  const n = base ? 0 : next('expense')
  return {
    id: base?.id ?? `exp_${Date.now().toString(36)}`,
    number: base?.number ?? `EXP-${v.date.slice(0, 4)}-${String(n).padStart(4, '0')}`,
    branchId: v.branchId,
    category: v.category,
    description: v.description,
    vendor: v.vendor,
    amount: split.amount,
    vatRate: v.vatRate,
    vat: split.vat,
    total: split.total,
    method: v.method,
    paidFrom: v.method === 'cash' ? v.paidFrom : 'bank',
    date: v.date,
    receipt: v.receipt,
    note: v.note,
    recurringId: base?.recurringId ?? null,
    createdBy: base?.createdBy ?? user.id,
    createdAt: base?.createdAt ?? new Date().toISOString(),
  }
}

function nextOccurrence(dayOfMonth: number, from: string) {
  const day = String(dayOfMonth).padStart(2, '0')
  const sameMonth = `${from.slice(0, 7)}-${day}`
  return sameMonth >= from
    ? sameMonth
    : `${addDays(`${from.slice(0, 7)}-28`, 5).slice(0, 7)}-${day}`
}

const EXPENSE_FIELDS: (keyof Expense)[] = [
  'category',
  'description',
  'vendor',
  'amount',
  'vat',
  'total',
  'method',
  'paidFrom',
  'date',
  'branchId',
]

const expenseHandlers = [
  http.get(api('/finance/expenses'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'expenses.view')
    const url = new URL(request.url)
    const scope = branchScope(user, null)
    const rows = db.fin.expenses.filter((e) => !scope || scope.includes(e.branchId)).map(expenseRow)
    return HttpResponse.json(
      applyListQuery(rows, url, {
        search: (e) => [e.number, e.description, e.vendor, e.note],
        filters: {
          category: { type: 'in', get: (e) => e.category },
          branchId: { type: 'in', get: (e) => e.branchId },
          method: { type: 'in', get: (e) => e.method },
          paidFrom: { type: 'in', get: (e) => e.paidFrom },
          date: { type: 'dateRange', get: (e) => `${e.date}T12:00:00+04:00` },
          total: { type: 'numberRange', get: (e) => e.total },
        },
        sorters: {
          date: (e) => e.date,
          number: (e) => e.number,
          category: (e) => e.category,
          vendor: (e) => e.vendor,
          amount: (e) => e.amount,
          vat: (e) => e.vat,
          total: (e) => e.total,
        },
        defaultSort: [
          { id: 'date', desc: true },
          { id: 'number', desc: true },
        ],
      }),
    )
  }),

  http.get(api('/finance/expenses/summary'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'expenses.view')
    const url = new URL(request.url)
    const { from, to } = dateRange(url, 90)
    return HttpResponse.json(expenseSummary(db, from, to, scopeOf(user, url)))
  }),

  http.post(api('/finance/expenses'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'expenses.create')
    const expense = buildExpense(user, await request.json())
    db.fin.expenses.push(expense)
    audit(user, 'created', 'expenses', { id: expense.id, label: expense.number }, [
      { field: 'category', before: null, after: expense.category },
      { field: 'total', before: null, after: expense.total },
    ])
    persist()
    return HttpResponse.json(expenseRow(expense), { status: 201 })
  }),

  http.patch(api('/finance/expenses/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'expenses.edit')
    const current = findExpense(String(params.id))
    assertOpenPeriod(current.date)
    const before = structuredClone(current)
    const after = buildExpense(user, await request.json(), current)
    Object.assign(current, after)
    audit(
      user,
      'updated',
      'expenses',
      { id: current.id, label: current.number },
      diff(before, current, EXPENSE_FIELDS),
    )
    persist()
    return HttpResponse.json(expenseRow(current))
  }),

  http.delete(api('/finance/expenses/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'expenses.delete')
    const e = findExpense(String(params.id))
    assertOpenPeriod(e.date)
    db.fin.expenses = db.fin.expenses.filter((x) => x.id !== e.id)
    audit(user, 'deleted', 'expenses', { id: e.id, label: e.number }, [
      { field: 'total', before: e.total, after: null },
    ])
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(api('/finance/recurring-expenses'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'expenses.view')
    const scope = branchScope(user, null)
    return HttpResponse.json(
      db.fin.recurring
        .filter((r) => !scope || scope.includes(r.branchId))
        .sort(
          (a, b) =>
            a.nextDate.localeCompare(b.nextDate) || a.description.localeCompare(b.description),
        ),
    )
  }),

  http.post(api('/finance/recurring-expenses'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'expenses.create')
    const v = parse(recurringFormSchema, await request.json())
    requireBranch(user, v.branchId)
    const rec: RecurringExpense = {
      ...v,
      paidFrom: v.method === 'cash' ? v.paidFrom : 'bank',
      id: `rec_${Date.now().toString(36)}`,
      nextDate: nextOccurrence(v.dayOfMonth, today()),
      createdAt: new Date().toISOString(),
    }
    db.fin.recurring.push(rec)
    audit(user, 'created', 'expenses', { id: rec.id, label: rec.description }, [
      { field: 'amount', before: null, after: rec.amount },
      { field: 'dayOfMonth', before: null, after: rec.dayOfMonth },
    ])
    persist()
    return HttpResponse.json(rec, { status: 201 })
  }),

  http.patch(api('/finance/recurring-expenses/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'expenses.edit')
    const rec = db.fin.recurring.find((r) => r.id === params.id)
    if (!rec) throw fail(404, 'NOT_FOUND', 'Recurring expense not found.')
    const v = parse(recurringFormSchema, await request.json())
    requireBranch(user, v.branchId)
    const before = structuredClone(rec)
    Object.assign(rec, v, { paidFrom: v.method === 'cash' ? v.paidFrom : 'bank' })
    if (v.dayOfMonth !== before.dayOfMonth || (v.active && !before.active))
      rec.nextDate = nextOccurrence(v.dayOfMonth, today())
    audit(
      user,
      'updated',
      'expenses',
      { id: rec.id, label: rec.description },
      diff(before, rec, ['amount', 'dayOfMonth', 'active', 'category', 'vendor']),
    )
    persist()
    return HttpResponse.json(rec)
  }),

  http.delete(api('/finance/recurring-expenses/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'expenses.delete')
    const rec = db.fin.recurring.find((r) => r.id === params.id)
    if (!rec) throw fail(404, 'NOT_FOUND', 'Recurring expense not found.')
    db.fin.recurring = db.fin.recurring.filter((r) => r.id !== rec.id)
    audit(user, 'deleted', 'expenses', { id: rec.id, label: rec.description })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /** Books every recurring expense that has come due (one per missed month). */
  http.post(api('/finance/recurring-expenses/run'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'expenses.create')
    const scope = branchScope(user, null)
    const now = today()
    const created: Expense[] = []
    for (const rec of db.fin.recurring) {
      if (!rec.active || (scope && !scope.includes(rec.branchId))) continue
      let guard = 0
      while (rec.nextDate <= now && guard++ < 24) {
        const date = rec.nextDate < db.fin.startDate ? db.fin.startDate : rec.nextDate
        const split = splitVat(rec.amount, rec.vatRate, false)
        const n = next('expense')
        const e: Expense = {
          id: `exp_${Date.now().toString(36)}${guard}${created.length}`,
          number: `EXP-${date.slice(0, 4)}-${String(n).padStart(4, '0')}`,
          branchId: rec.branchId,
          category: rec.category,
          description: rec.description,
          vendor: rec.vendor,
          amount: split.amount,
          vatRate: rec.vatRate,
          vat: split.vat,
          total: split.total,
          method: rec.method,
          paidFrom: rec.paidFrom,
          date,
          receipt: null,
          note: '',
          recurringId: rec.id,
          createdBy: user.id,
          createdAt: new Date().toISOString(),
        }
        db.fin.expenses.push(e)
        created.push(e)
        rec.nextDate = nextOccurrence(rec.dayOfMonth, addDays(rec.nextDate, 1))
      }
    }
    const total = r2(created.reduce((s, e) => s + e.total, 0))
    if (created.length)
      audit(
        user,
        'created',
        'expenses',
        { id: 'recurring', label: `${created.length} recurring expenses` },
        [
          { field: 'count', before: null, after: created.length },
          { field: 'total', before: null, after: total },
        ],
      )
    persist()
    return HttpResponse.json({ created: created.length, total })
  }),
]

/* ─── Chart of accounts ─────────────────────────────────────────────────── */

function findAccount(id: string) {
  const a = db.fin.accounts.find((x) => x.id === id)
  if (!a) throw fail(404, 'NOT_FOUND', 'Account not found.')
  return a
}

function postedAccounts() {
  const used = new Set<string>()
  for (const e of getLedger(db).entries) for (const l of e.lines) used.add(l.accountId)
  return used
}

function checkParent(parentId: string | null, type: string, selfId?: string) {
  if (!parentId) return
  const parent = db.fin.accounts.find((a) => a.id === parentId)
  if (!parent || !parent.isGroup || parent.type !== type || parent.id === selfId)
    throw invalid('parentId', 'validation.accountParent')
  // No cycles: the parent cannot sit under the account itself
  let p: string | null = parent.parentId
  while (p) {
    if (p === selfId) throw invalid('parentId', 'validation.accountParent')
    const id: string = p
    p = db.fin.accounts.find((a) => a.id === id)?.parentId ?? null
  }
}

const accountLabel = (a: { code: string; nameEn: string }) => `${a.code} ${a.nameEn}`

const accountHandlers = [
  http.get(api('/finance/accounts'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'accounting.view')
    const url = new URL(request.url)
    const asOf = url.searchParams.get('asOf') || today()
    return HttpResponse.json(accountRows(db, asOf, scopeOf(user, url)))
  }),

  http.post(api('/finance/accounts'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'accounting.create')
    const v = parse(accountFormSchema, await request.json())
    if (db.fin.accounts.some((a) => a.code === v.code))
      throw invalid('code', 'validation.accountCodeTaken')
    checkParent(v.parentId, v.type)
    const account = {
      ...v,
      id: `acc_${v.code}`,
      system: false,
      cashKind: v.type === 'asset' && !v.isGroup ? v.cashKind : null,
    }
    db.fin.accounts.push(account)
    audit(user, 'created', 'accounting', { id: account.id, label: accountLabel(account) })
    persist()
    return HttpResponse.json(account, { status: 201 })
  }),

  http.patch(api('/finance/accounts/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'accounting.edit')
    const account = findAccount(String(params.id))
    const v = parse(accountFormSchema, await request.json())
    if (
      account.system &&
      (v.code !== account.code ||
        v.type !== account.type ||
        v.isGroup !== account.isGroup ||
        !v.active)
    )
      throw fail(
        409,
        'SYSTEM_ACCOUNT',
        'Automatic postings use this account: its code, type and status cannot change.',
      )
    if (db.fin.accounts.some((a) => a.code === v.code && a.id !== account.id))
      throw invalid('code', 'validation.accountCodeTaken')
    checkParent(v.parentId, v.type, account.id)
    const hasChildren = db.fin.accounts.some((a) => a.parentId === account.id)
    if (account.isGroup && !v.isGroup && hasChildren)
      throw invalid('isGroup', 'validation.accountHasChildren')
    if (!account.isGroup && v.isGroup && postedAccounts().has(account.id))
      throw invalid('isGroup', 'validation.accountHasPostings')
    const before = structuredClone(account)
    Object.assign(account, v, {
      cashKind: v.type === 'asset' && !v.isGroup ? v.cashKind : null,
    })
    audit(
      user,
      'updated',
      'accounting',
      { id: account.id, label: accountLabel(account) },
      diff(before, account, ['code', 'nameEn', 'nameAr', 'parentId', 'active', 'cashKind']),
    )
    persist()
    return HttpResponse.json(account)
  }),

  http.delete(api('/finance/accounts/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'accounting.delete')
    const account = findAccount(String(params.id))
    if (account.system) throw fail(409, 'SYSTEM_ACCOUNT', 'Automatic postings use this account.')
    if (db.fin.accounts.some((a) => a.parentId === account.id))
      throw fail(409, 'HAS_CHILDREN', 'Move or delete the accounts under it first.')
    if (postedAccounts().has(account.id))
      throw fail(409, 'HAS_POSTINGS', 'This account has postings.')
    db.fin.accounts = db.fin.accounts.filter((a) => a.id !== account.id)
    audit(user, 'deleted', 'accounting', { id: account.id, label: accountLabel(account) })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),
]

/* ─── Journal entries ───────────────────────────────────────────────────── */

const journalHandlers = [
  http.get(api('/finance/journals'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'accounting.view')
    const url = new URL(request.url)
    const rows = entriesInScope(db, branchScope(user, null)).map(journalRow)
    return HttpResponse.json(
      applyListQuery(rows, url, {
        search: (e) => [e.number, e.memo, e.reference?.label],
        filters: {
          source: { type: 'in', get: (e) => e.source },
          branchId: { type: 'in', get: (e) => e.branchId ?? 'none' },
          date: { type: 'dateRange', get: (e) => `${e.date}T12:00:00+04:00` },
          total: { type: 'numberRange', get: (e) => e.total },
        },
        sorters: {
          date: (e) => e.date,
          number: (e) => e.number,
          total: (e) => e.total,
          source: (e) => e.source,
        },
        defaultSort: [
          { id: 'date', desc: true },
          { id: 'number', desc: true },
        ],
      }),
    )
  }),

  http.get(api('/finance/journals/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'accounting.view')
    const e = getLedger(db).byId.get(String(params.id))
    if (!e) throw fail(404, 'NOT_FOUND', 'Journal entry not found.')
    return HttpResponse.json(journalDetail(db, e))
  }),

  http.post(api('/finance/journals'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'accounting.create')
    const v = parse(journalFormSchema, await request.json())
    requireDate(v.date)
    assertBooksOpen(v.date)
    if (v.branchId) requireBranch(user, v.branchId)
    v.lines.forEach((l, i) => {
      const a = db.fin.accounts.find((x) => x.id === l.accountId)
      if (!a || a.isGroup || !a.active)
        throw invalid(`lines.${i}.accountId`, 'validation.accountPostable')
    })
    const n = next('journal')
    const entry: JournalEntry = {
      id: `je_jv_${n}_${Date.now().toString(36)}`,
      number: `JV-${String(n).padStart(4, '0')}`,
      date: v.date,
      memo: v.memo,
      source: 'manual',
      reference: null,
      branchId: v.branchId,
      lines: v.lines.map((l) => ({
        accountId: l.accountId,
        debit: r2(l.debit),
        credit: r2(l.credit),
        branchId: v.branchId,
        memo: l.memo,
      })),
      createdBy: user.id,
      createdAt: new Date().toISOString(),
      readOnly: false,
      reversedBy: null,
      reverses: null,
    }
    db.fin.journals.push(entry)
    audit(user, 'created', 'accounting', { id: entry.id, label: entry.number }, [
      { field: 'total', before: null, after: journalTotals(entry.lines).debit },
      { field: 'memo', before: null, after: entry.memo },
    ])
    persist()
    return HttpResponse.json(journalDetail(db, entry), { status: 201 })
  }),

  http.post(api('/finance/journals/:id/reverse'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'accounting.edit')
    const original = db.fin.journals.find((j) => j.id === params.id)
    if (!original) {
      if (getLedger(db).byId.has(String(params.id)))
        throw fail(409, 'READ_ONLY', 'Automatic entries change with their source document.')
      throw fail(404, 'NOT_FOUND', 'Journal entry not found.')
    }
    if (original.reversedBy || original.source === 'reversal')
      throw fail(409, 'ALREADY_REVERSED', 'This entry was already reversed.')
    const body = (await request.json().catch(() => ({}))) as { date?: string }
    const date = body.date ? requireDate(body.date) : today()
    if (date < original.date) throw invalid('date', 'validation.reverseDate')
    const n = next('journal')
    const reversal: JournalEntry = {
      ...original,
      id: `je_jv_${n}_${Date.now().toString(36)}`,
      number: `JV-${String(n).padStart(4, '0')}`,
      date,
      memo: `Reversal of ${original.number}`,
      source: 'reversal',
      reference: { kind: 'journal', id: original.id, label: original.number },
      lines: original.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })),
      createdBy: user.id,
      createdAt: new Date().toISOString(),
      reversedBy: null,
      reverses: original.id,
    }
    original.reversedBy = reversal.id
    db.fin.journals.push(reversal)
    audit(user, 'cancelled', 'accounting', { id: original.id, label: original.number }, [
      { field: 'reversedBy', before: null, after: reversal.number },
    ])
    persist()
    return HttpResponse.json(journalDetail(db, reversal), { status: 201 })
  }),
]

/* ─── Cash, bank and settlements ────────────────────────────────────────── */

const cashHandlers = [
  http.get(api('/finance/cash-bank'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'accounting.view')
    return HttpResponse.json(cashBank(db, scopeOf(user, new URL(request.url))))
  }),

  http.post(api('/finance/deposits'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'accounting.create')
    const v = parse(depositFormSchema, await request.json())
    requireDate(v.date)
    const account = db.fin.accounts.find((a) => a.id === v.accountId)
    if (!account || account.cashKind !== 'bank') throw invalid('accountId', 'validation.required')
    const done = depositedShiftIds(db)
    const shifts = v.shiftIds.map((id) => db.ops.shifts.find((s) => s.id === id))
    if (shifts.some((s) => !s || s.status !== 'closed' || done.has(s.id)))
      throw fail(
        409,
        'ALREADY_DEPOSITED',
        'A selected shift is still open or was already deposited.',
      )
    const closed = shifts.filter((s) => s !== undefined)
    const branchIds = new Set(closed.map((s) => s.branchId))
    if (branchIds.size !== 1) throw invalid('shiftIds', 'validation.oneBranch')
    const branchId = [...branchIds][0]!
    requireBranch(user, branchId, 'shiftIds')
    const amount = r2(
      closed.reduce((s, x) => s + (x.countedCash ?? x.expectedCash ?? 0) - x.openingCash, 0),
    )
    const lastClose = closed
      .map((s) => dubaiDate(Date.parse(s.closedAt ?? s.openedAt)))
      .sort()
      .at(-1)!
    if (v.date < lastClose) throw invalid('date', 'validation.depositDate')
    const n = next('deposit')
    const deposit = {
      id: `dep_${Date.now().toString(36)}`,
      number: `DEP-${String(n).padStart(4, '0')}`,
      date: v.date,
      branchId,
      shiftIds: v.shiftIds,
      accountId: v.accountId,
      amount,
      reference: v.reference,
      by: user.id,
      createdAt: new Date().toISOString(),
    }
    db.fin.deposits.push(deposit)
    audit(user, 'created', 'accounting', { id: deposit.id, label: deposit.number }, [
      { field: 'amount', before: null, after: amount },
      { field: 'shifts', before: null, after: closed.map((s) => s.number) },
    ])
    persist()
    return HttpResponse.json(deposit, { status: 201 })
  }),

  http.post(api('/finance/transfers'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'accounting.create')
    const v = parse(transferFormSchema, await request.json())
    requireDate(v.date)
    assertBooksOpen(v.date)
    const from = db.fin.accounts.find((a) => a.id === v.fromAccountId)
    const to = db.fin.accounts.find((a) => a.id === v.toAccountId)
    if (!from?.cashKind) throw invalid('fromAccountId', 'validation.required')
    if (!to?.cashKind) throw invalid('toAccountId', 'validation.required')
    if ((from.cashKind === 'cash' || to.cashKind === 'cash') && !v.branchId)
      throw invalid('branchId', 'validation.required')
    if (v.branchId) requireBranch(user, v.branchId)
    const n = next('transfer')
    const transfer = {
      id: `trf_${Date.now().toString(36)}`,
      number: `TRF-${String(n).padStart(4, '0')}`,
      date: v.date,
      fromAccountId: from.id,
      toAccountId: to.id,
      branchId: v.branchId,
      amount: r2(v.amount),
      memo: v.memo,
      by: user.id,
      createdAt: new Date().toISOString(),
    }
    db.fin.transfers.push(transfer)
    audit(user, 'created', 'accounting', { id: transfer.id, label: transfer.number }, [
      { field: 'amount', before: null, after: transfer.amount },
      { field: 'from', before: null, after: from.code },
      { field: 'to', before: null, after: to.code },
    ])
    persist()
    return HttpResponse.json(transfer, { status: 201 })
  }),

  http.get(api('/finance/settlements'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'accounting.view')
    const url = new URL(request.url)
    const scope = branchScope(user, null)
    const rows = getLedger(db).settlements.filter((s) => !scope || scope.includes(s.branchId))
    return HttpResponse.json(
      applyListQuery(rows, url, {
        search: (s) => [s.reference, s.aggregator],
        filters: {
          aggregator: { type: 'in', get: (s) => s.aggregator },
          status: { type: 'in', get: (s) => s.status },
          branchId: { type: 'in', get: (s) => s.branchId },
          from: { type: 'dateRange', get: (s) => `${s.from}T12:00:00+04:00` },
        },
        sorters: {
          from: (s) => s.from,
          gross: (s) => s.gross,
          expected: (s) => s.expected,
          received: (s) => s.received,
          difference: (s) => s.difference,
        },
        defaultSort: [{ id: 'from', desc: true }],
      }),
    )
  }),

  http.get(api('/finance/settlements/summary'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'accounting.view')
    const scope = scopeOf(user, new URL(request.url))
    const rows = getLedger(db).settlements.filter((s) => !scope || scope.includes(s.branchId))
    const of = (status: string) => rows.filter((r) => r.status === status)
    const sumOf = (list: typeof rows, pick: (r: (typeof rows)[number]) => number) =>
      r2(list.reduce((s, r) => s + pick(r), 0))
    return HttpResponse.json({
      pending: { count: of('pending').length, expected: sumOf(of('pending'), (r) => r.expected) },
      short: {
        count: of('short').length,
        difference: sumOf(of('short'), (r) => r.difference ?? 0),
      },
      over: { count: of('over').length, difference: sumOf(of('over'), (r) => r.difference ?? 0) },
      matched: { count: of('matched').length },
      commission: sumOf(rows, (r) => r.commission),
    })
  }),

  http.post(api('/finance/settlements/:id/receive'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'accounting.edit')
    const row = getLedger(db).settlements.find((s) => s.id === params.id)
    if (!row) throw fail(404, 'NOT_FOUND', 'Settlement not found.')
    if (row.status !== 'pending')
      throw fail(409, 'ALREADY_RECEIVED', 'This payout was already recorded.')
    requireBranch(user, row.branchId, 'amount')
    const v = parse(settlementReceiveSchema, await request.json())
    requireDate(v.date)
    if (v.date < row.from) throw invalid('date', 'validation.depositDate')
    db.fin.settlements = db.fin.settlements.filter((s) => s.id !== row.id)
    db.fin.settlements.push({
      id: row.id,
      aggregator: row.aggregator,
      branchId: row.branchId,
      from: row.from,
      to: row.to,
      received: r2(v.amount),
      receivedAt: v.date,
      reference: v.reference,
    })
    audit(
      user,
      'received',
      'accounting',
      { id: row.id, label: `${row.aggregator} ${row.from} – ${row.to}` },
      [
        { field: 'expected', before: null, after: row.expected },
        { field: 'received', before: null, after: r2(v.amount) },
      ],
    )
    persist()
    return HttpResponse.json(getLedger(db).settlements.find((s) => s.id === row.id))
  }),
]

/* ─── Statements and ledger ─────────────────────────────────────────────── */

const statementHandlers = [
  http.get(api('/finance/statements/pnl'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, ['accounting.view', 'reports.view'])
    const url = new URL(request.url)
    const { from, to } = dateRange(url)
    return HttpResponse.json(pnl(db, from, to, scopeOf(user, url), compareOf(url)))
  }),

  http.get(api('/finance/statements/balance-sheet'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['accounting.view', 'reports.view'])
    const url = new URL(request.url)
    const asOf = requireDate(url.searchParams.get('asOf') || today(), 'asOf')
    return HttpResponse.json(balanceSheet(db, asOf, compareOf(url)))
  }),

  http.get(api('/finance/statements/trial-balance'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, ['accounting.view', 'reports.view'])
    const url = new URL(request.url)
    const { from, to } = dateRange(url)
    return HttpResponse.json(trialBalance(db, from, to, scopeOf(user, url)))
  }),

  http.get(api('/finance/ledger'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'accounting.view')
    const url = new URL(request.url)
    const id = url.searchParams.get('accountId')
    if (!id) throw invalid('accountId', 'validation.required')
    const account = findAccount(id)
    const { from, to } = dateRange(url)
    const pageSize = Math.min(Math.max(Number(url.searchParams.get('pageSize')) || 50, 1), 5000)
    return HttpResponse.json(
      ledgerPage(db, account, {
        from,
        to,
        branchIds: scopeOf(user, url),
        page: Number(url.searchParams.get('page')) || 1,
        pageSize,
      }),
    )
  }),
]

/* ─── VAT ───────────────────────────────────────────────────────────────── */

const vatSettings = (): VatSettings => ({
  trn: db.profile.trn,
  rate: db.profile.vatPercent,
  periodicity: db.fin.vat.periodicity,
  firstMonth: db.fin.vat.firstMonth,
  pricesIncludeVat: db.profile.pricesIncludeVat,
})

const vatHandlers = [
  http.get(api('/finance/vat/settings'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['accounting.view', 'settings.view'])
    return HttpResponse.json(vatSettings())
  }),

  http.put(api('/finance/vat/settings'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['settings.edit', 'accounting.edit'])
    const v = parse(vatSettingsSchema, await request.json())
    const before = vatSettings()
    db.profile.trn = v.trn
    db.profile.vatPercent = v.rate
    db.fin.vat.periodicity = v.periodicity
    db.fin.vat.firstMonth = v.firstMonth
    audit(
      user,
      'updated',
      'accounting',
      { id: 'vat_settings', label: 'VAT settings' },
      diff(before, vatSettings(), ['trn', 'rate', 'periodicity', 'firstMonth']),
    )
    persist()
    return HttpResponse.json(vatSettings())
  }),

  http.get(api('/finance/vat/periods'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'accounting.view')
    return HttpResponse.json(vatPeriods(db))
  }),

  http.get(api('/finance/vat/summary'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'accounting.view')
    const url = new URL(request.url)
    const { from, to } = dateRange(url, 90)
    const docs = vatDocuments(db, from, to, scopeOf(user, url))
    return HttpResponse.json(buildVatSummary(docs, { from, to }, db.profile.vatPercent))
  }),

  http.get(api('/finance/vat/documents'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, 'accounting.view')
    const url = new URL(request.url)
    const { from, to } = dateRange(url, 90)
    const docs = vatDocuments(db, from, to, branchScope(user, null))
    return HttpResponse.json(
      applyListQuery<VatDocument>(docs, url, {
        search: (d) => [d.reference, d.counterparty],
        filters: {
          kind: { type: 'in', get: (d) => d.kind },
          emirate: { type: 'in', get: (d) => d.emirate },
          branchId: { type: 'in', get: (d) => d.branchId },
          vat: { type: 'numberRange', get: (d) => d.vat },
        },
        sorters: {
          date: (d) => d.date,
          base: (d) => d.base,
          vat: (d) => d.vat,
          kind: (d) => d.kind,
        },
        defaultSort: [{ id: 'date', desc: true }],
      }),
    )
  }),

  http.post(api('/finance/vat/periods/:key/file'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'accounting.closePeriod')
    const period = vatPeriods(db).find((p) => p.key === params.key)
    if (!period) throw fail(404, 'NOT_FOUND', 'VAT period not found.')
    if (period.status === 'filed')
      throw fail(409, 'ALREADY_FILED', 'This return was already filed.')
    if (period.status === 'open') throw fail(409, 'PERIOD_OPEN', 'The period has not ended yet.')
    db.fin.vat.filed[period.key] = today()
    audit(
      user,
      'closed',
      'accounting',
      { id: `vat_${period.key}`, label: `VAT return ${period.from} – ${period.to}` },
      [{ field: 'status', before: 'due', after: 'filed' }],
    )
    persist()
    return HttpResponse.json(vatPeriods(db).find((p) => p.key === period.key))
  }),
]

export const financeHandlers = [
  ...expenseHandlers,
  ...accountHandlers,
  ...journalHandlers,
  ...cashHandlers,
  ...statementHandlers,
  ...vatHandlers,
]
