import { getRouteApi } from '@tanstack/react-router'
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Printer,
  Scale,
  TrendingUp,
} from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Combobox } from '@/components/back-office/combobox'
import { PrintSheet, PrintTable, printA4 } from '@/components/back-office/print-sheet'
import { Segmented } from '@/components/back-office/segmented'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import {
  useAccounts,
  useBalanceSheet,
  useLedger,
  usePnl,
  useTrialBalance,
} from '../api/use-accounting'
import type {
  BalanceSheet,
  CompareTo,
  LedgerPage,
  PnlReport,
  StatementReport,
  StatementRow,
  StatementSearch,
  TrialBalance,
} from '../schemas/accounting.schema'
import {
  AccountingTabs,
  CompareSelect,
  downloadRows,
  type Period,
  PeriodControl,
  periodPreset,
  SourceBadge,
  todayIso,
  useActiveBranch,
} from './finance-ui'
import { flattenRows, StatementHead, StatementSection, TotalRow } from './statement-table'

const routeApi = getRouteApi('/_app/accounting/statements')
const LEDGER_PAGE = 50

/** P&L, balance sheet, trial balance and general ledger with comparison, print and export. */
export function StatementsPage() {
  const { t } = useTranslation()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const branchId = useActiveBranch()
  const report = search.report
  const fallback = periodPreset('thisMonth')
  const period: Period = { from: search.from ?? fallback.from, to: search.to ?? fallback.to }
  const compare: CompareTo =
    search.compare ?? (report === 'pnl' || report === 'balance' ? 'previous' : 'none')
  const asOf = search.asOf ?? todayIso()

  const set = (patch: Partial<StatementSearch>) =>
    void navigate({ search: (cur) => ({ ...cur, ...patch }), replace: true })

  return (
    <>
      <PageHeader
        title={t('nav.accounting')}
        description={t('fin.statements.description')}
        breadcrumbs={[
          { label: t('nav.accounting'), to: '/accounting' },
          { label: t('fin.tabs.statements') },
        ]}
      >
        <AccountingTabs active="statements" />
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented<StatementReport>
          value={report}
          onChange={(r) => set({ report: r, page: undefined })}
          aria-label={t('fin.statements.report')}
          options={[
            { value: 'pnl', label: t('fin.statements.pnl'), icon: TrendingUp },
            { value: 'balance', label: t('fin.statements.balance'), icon: Scale },
            { value: 'trial', label: t('fin.statements.trial'), icon: FileSpreadsheet },
            { value: 'ledger', label: t('fin.statements.ledger'), icon: BookOpen },
          ]}
        />
      </div>

      {report === 'pnl' && (
        <PnlView
          period={period}
          compare={compare}
          branchId={branchId}
          onPeriod={(p) => set(p)}
          onCompare={(c) => set({ compare: c })}
        />
      )}
      {report === 'balance' && (
        <BalanceView
          asOf={asOf}
          compare={compare}
          onAsOf={(d) => set({ asOf: d })}
          onCompare={(c) => set({ compare: c })}
        />
      )}
      {report === 'trial' && (
        <TrialView period={period} branchId={branchId} onPeriod={(p) => set(p)} />
      )}
      {report === 'ledger' && (
        <LedgerView
          period={period}
          branchId={branchId}
          accountId={search.accountId ?? null}
          page={search.page ?? 1}
          onPeriod={(p) => set({ ...p, page: undefined })}
          onAccount={(id) => set({ accountId: id, page: undefined })}
          onPage={(p) => set({ page: p })}
        />
      )}
    </>
  )
}

/* ─── Shared bits ───────────────────────────────────────────────────────── */

function Toolbar({
  children,
  onPrint,
  onExport,
  disabled,
}: {
  children: React.ReactNode
  onPrint: () => void
  onExport: () => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap items-center gap-3 border-b p-3">
      {children}
      <div className="ms-auto flex gap-2">
        <Button variant="outline" size="sm" onClick={onExport} disabled={disabled}>
          <Download />
          {t('fin.common.exportCsv')}
        </Button>
        <Button variant="outline" size="sm" onClick={onPrint} disabled={disabled}>
          <Printer />
          {t('fin.common.print')}
        </Button>
      </div>
    </div>
  )
}

function Loading() {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-8 w-full" />
      ))}
    </div>
  )
}

function useRowsOut() {
  const f = useBoFormat()
  return (roots: StatementRow[], withCompare: boolean) =>
    roots.flatMap((root) =>
      flattenRows(root).map(({ row, depth }) => [
        `${'  '.repeat(depth)}${row.code ? `${row.code} ` : ''}${f.pick(row.nameEn, row.nameAr)}`,
        row.amount,
        ...(withCompare ? [row.compare ?? ''] : []),
      ]),
    )
}

/* ─── P&L ───────────────────────────────────────────────────────────────── */

function PnlView({
  period,
  compare,
  branchId,
  onPeriod,
  onCompare,
}: {
  period: Period
  compare: CompareTo
  branchId: string | null
  onPeriod: (p: Period) => void
  onCompare: (c: CompareTo) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const pnl = usePnl({ ...period, branchId, compare })
  const rowsOut = useRowsOut()
  const r = pnl.data
  const hasCompare = Boolean(r?.comparePeriod)
  const range = (p: { from: string; to: string } | null) =>
    p ? `${f.date(p.from)} – ${f.date(p.to)}` : ''

  const lines = (rep: PnlReport) => [
    ...rowsOut([rep.revenue, rep.costOfSales], hasCompare),
    [
      t('fin.statements.grossProfit'),
      rep.grossProfit.amount,
      ...(hasCompare ? [rep.grossProfit.compare ?? ''] : []),
    ],
    ...rowsOut([rep.expenses], hasCompare),
    [
      t('fin.statements.netProfit'),
      rep.netProfit.amount,
      ...(hasCompare ? [rep.netProfit.compare ?? ''] : []),
    ],
  ]
  const head = (rep: PnlReport) => [
    t('fin.accounts.name'),
    range(rep.period),
    ...(hasCompare ? [range(rep.comparePeriod)] : []),
  ]

  return (
    <Card className="overflow-hidden">
      <Toolbar
        disabled={!r}
        onExport={() => r && downloadRows(`pnl-${period.from}-${period.to}`, head(r), lines(r))}
        onPrint={() =>
          r &&
          printA4(
            <PrintSheet title={t('fin.statements.pnl')} subtitle={range(r.period)}>
              <PrintTable
                head={head(r)}
                numeric={hasCompare ? [1, 2] : [1]}
                rows={lines(r).map((l) =>
                  l.map((c, i) => (i > 0 && typeof c === 'number' ? f.money(c) : c)),
                )}
              />
            </PrintSheet>,
          )
        }
      >
        <PeriodControl value={period} onChange={onPeriod} />
        <CompareSelect value={compare} onChange={onCompare} />
      </Toolbar>
      {pnl.isPending ? (
        <Loading />
      ) : pnl.isError ? (
        <ErrorState error={pnl.error} onRetry={() => void pnl.refetch()} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label={t('fin.statements.pnl')}>
            <StatementHead
              hasCompare={hasCompare}
              currentLabel={range(pnl.data.period)}
              compareLabel={range(pnl.data.comparePeriod)}
            />
            <tbody>
              <StatementSection root={pnl.data.revenue} hasCompare={hasCompare} />
              <StatementSection root={pnl.data.costOfSales} hasCompare={hasCompare} />
              <TotalRow
                label={t('fin.statements.grossProfit')}
                amount={pnl.data.grossProfit.amount}
                compare={pnl.data.grossProfit.compare}
                hasCompare={hasCompare}
              />
              <StatementSection root={pnl.data.expenses} hasCompare={hasCompare} />
              <TotalRow
                strong
                label={t('fin.statements.netProfit')}
                amount={pnl.data.netProfit.amount}
                compare={pnl.data.netProfit.compare}
                hasCompare={hasCompare}
              />
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

/* ─── Balance sheet ─────────────────────────────────────────────────────── */

function BalanceView({
  asOf,
  compare,
  onAsOf,
  onCompare,
}: {
  asOf: string
  compare: CompareTo
  onAsOf: (d: string) => void
  onCompare: (c: CompareTo) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const bs = useBalanceSheet({ asOf, compare })
  const rowsOut = useRowsOut()
  const r = bs.data
  const hasCompare = Boolean(r?.compareAsOf)
  const liabEq = (rep: BalanceSheet) => ({
    amount: rep.liabilities.amount + rep.equity.amount,
    compare:
      rep.liabilities.compare === null ? null : rep.liabilities.compare + (rep.equity.compare ?? 0),
  })
  const lines = (rep: BalanceSheet) => {
    const le = liabEq(rep)
    return [
      ...rowsOut([rep.assets, rep.liabilities, rep.equity], hasCompare),
      [t('fin.statements.totalLiabEquity'), le.amount, ...(hasCompare ? [le.compare ?? ''] : [])],
    ]
  }
  const head = (rep: BalanceSheet) => [
    t('fin.accounts.name'),
    f.date(rep.asOf),
    ...(hasCompare && rep.compareAsOf ? [f.date(rep.compareAsOf)] : []),
  ]

  return (
    <Card className="overflow-hidden">
      <Toolbar
        disabled={!r}
        onExport={() => r && downloadRows(`balance-sheet-${asOf}`, head(r), lines(r))}
        onPrint={() =>
          r &&
          printA4(
            <PrintSheet
              title={t('fin.statements.balance')}
              subtitle={t('fin.statements.asOfDate', { date: f.date(r.asOf) })}
            >
              <PrintTable
                head={head(r)}
                numeric={hasCompare ? [1, 2] : [1]}
                rows={lines(r).map((l) =>
                  l.map((c, i) => (i > 0 && typeof c === 'number' ? f.money(c) : c)),
                )}
              />
            </PrintSheet>,
          )
        }
      >
        <div className="flex items-center gap-2">
          <Label htmlFor="bs-asof" className="text-sm text-muted-foreground">
            {t('fin.common.asOf')}
          </Label>
          <Input
            id="bs-asof"
            type="date"
            className="num h-9 w-40"
            value={asOf}
            onChange={(e) => e.target.value && onAsOf(e.target.value)}
          />
        </div>
        <CompareSelect value={compare} onChange={onCompare} />
      </Toolbar>
      {bs.isPending ? (
        <Loading />
      ) : bs.isError ? (
        <ErrorState error={bs.error} onRetry={() => void bs.refetch()} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label={t('fin.statements.balance')}>
              <StatementHead
                hasCompare={hasCompare}
                currentLabel={f.date(bs.data.asOf)}
                compareLabel={bs.data.compareAsOf ? f.date(bs.data.compareAsOf) : undefined}
              />
              <tbody>
                <StatementSection root={bs.data.assets} hasCompare={hasCompare} />
                <TotalRow
                  label={t('fin.statements.totalAssets')}
                  amount={bs.data.assets.amount}
                  compare={bs.data.assets.compare}
                  hasCompare={hasCompare}
                />
                <StatementSection root={bs.data.liabilities} hasCompare={hasCompare} />
                <StatementSection root={bs.data.equity} hasCompare={hasCompare} />
                <TotalRow
                  strong
                  label={t('fin.statements.totalLiabEquity')}
                  amount={liabEq(bs.data).amount}
                  compare={liabEq(bs.data).compare}
                  hasCompare={hasCompare}
                />
              </tbody>
            </table>
          </div>
          <p
            role="status"
            className={cn(
              'border-t px-4 py-3 text-sm',
              bs.data.difference === 0 ? 'text-success' : 'text-destructive',
            )}
          >
            {bs.data.difference === 0
              ? t('fin.statements.balanced')
              : t('fin.statements.outOfBalance', { amount: f.money(bs.data.difference) })}
          </p>
        </>
      )}
    </Card>
  )
}

/* ─── Trial balance ─────────────────────────────────────────────────────── */

function TrialView({
  period,
  branchId,
  onPeriod,
}: {
  period: Period
  branchId: string | null
  onPeriod: (p: Period) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const tb = useTrialBalance({ ...period, branchId })
  const head = [
    t('fin.accounts.code'),
    t('fin.accounts.name'),
    t('fin.statements.openingDr'),
    t('fin.statements.openingCr'),
    t('fin.common.debit'),
    t('fin.common.credit'),
    t('fin.statements.closingDr'),
    t('fin.statements.closingCr'),
  ]
  const lines = (r: TrialBalance) => [
    ...r.rows.map((row) => [
      row.code,
      f.pick(row.nameEn, row.nameAr),
      row.openingDebit,
      row.openingCredit,
      row.debit,
      row.credit,
      row.closingDebit,
      row.closingCredit,
    ]),
    [
      '',
      t('fin.common.total'),
      r.totals.openingDebit,
      r.totals.openingCredit,
      r.totals.debit,
      r.totals.credit,
      r.totals.closingDebit,
      r.totals.closingCredit,
    ],
  ]
  const cell = (n: number) => (n ? f.money(n) : '')

  return (
    <Card className="overflow-hidden">
      <Toolbar
        disabled={!tb.data}
        onExport={() =>
          tb.data && downloadRows(`trial-balance-${period.from}-${period.to}`, head, lines(tb.data))
        }
        onPrint={() =>
          tb.data &&
          printA4(
            <PrintSheet
              title={t('fin.statements.trial')}
              subtitle={`${f.date(period.from)} – ${f.date(period.to)}`}
            >
              <PrintTable
                head={head}
                numeric={[2, 3, 4, 5, 6, 7]}
                rows={lines(tb.data).map((l) =>
                  l.map((c) => (typeof c === 'number' ? cell(c) : c)),
                )}
              />
            </PrintSheet>,
          )
        }
      >
        <PeriodControl value={period} onChange={onPeriod} />
      </Toolbar>
      {tb.isPending ? (
        <Loading />
      ) : tb.isError ? (
        <ErrorState error={tb.error} onRetry={() => void tb.refetch()} />
      ) : tb.data.rows.length === 0 ? (
        <EmptyState icon={FileSpreadsheet} title={t('fin.statements.noActivity')} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label={t('fin.statements.trial')}>
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="px-3 py-2 text-start font-medium" colSpan={2}>
                  {t('fin.accounts.name')}
                </th>
                <th className="px-3 py-2 text-center font-medium" colSpan={2}>
                  {t('fin.statements.opening')}
                </th>
                <th className="px-3 py-2 text-center font-medium" colSpan={2}>
                  {t('fin.statements.movement')}
                </th>
                <th className="px-3 py-2 text-center font-medium" colSpan={2}>
                  {t('fin.statements.closing')}
                </th>
              </tr>
              <tr className="border-b">
                <th className="px-3 py-1.5 text-start font-medium">{t('fin.accounts.code')}</th>
                <th className="px-3 py-1.5 text-start font-medium">{t('fin.accounts.name')}</th>
                {[0, 1, 2].map((i) => (
                  <FragmentDrCr key={i} />
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {tb.data.rows.map((row) => (
                <tr key={row.accountId} className="hover:bg-muted/30">
                  <td className="num px-3 py-1.5">{row.code}</td>
                  <td className="px-3 py-1.5">{f.pick(row.nameEn, row.nameAr)}</td>
                  {[
                    row.openingDebit,
                    row.openingCredit,
                    row.debit,
                    row.credit,
                    row.closingDebit,
                    row.closingCredit,
                  ].map((n, i) => (
                    <td key={i} className="num whitespace-nowrap px-3 py-1.5 text-end">
                      {cell(n)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 bg-muted/30 font-semibold">
              <tr>
                <td className="px-3 py-2" colSpan={2}>
                  {t('fin.common.total')}
                </td>
                {[
                  tb.data.totals.openingDebit,
                  tb.data.totals.openingCredit,
                  tb.data.totals.debit,
                  tb.data.totals.credit,
                  tb.data.totals.closingDebit,
                  tb.data.totals.closingCredit,
                ].map((n, i) => (
                  <td key={i} className="num whitespace-nowrap px-3 py-2 text-end">
                    {f.money(n)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  )
}

function FragmentDrCr() {
  const { t } = useTranslation()
  return (
    <>
      <th className="px-3 py-1.5 text-end font-medium">{t('fin.common.debit')}</th>
      <th className="px-3 py-1.5 text-end font-medium">{t('fin.common.credit')}</th>
    </>
  )
}

/* ─── General ledger ────────────────────────────────────────────────────── */

function LedgerView({
  period,
  branchId,
  accountId,
  page,
  onPeriod,
  onAccount,
  onPage,
}: {
  period: Period
  branchId: string | null
  accountId: string | null
  page: number
  onPeriod: (p: Period) => void
  onAccount: (id: string) => void
  onPage: (p: number) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const accounts = useAccounts()
  const ledger = useLedger(
    accountId ? { ...period, branchId, accountId, page, pageSize: LEDGER_PAGE } : null,
  )
  const options = useMemo(
    () =>
      (accounts.data ?? []).map((a) => ({
        value: a.id,
        label: `${a.code} · ${f.localized(a)}`,
        hint: a.isGroup ? t('fin.accounts.group') : undefined,
        keywords: [a.code, a.nameEn, a.nameAr],
      })),
    [accounts.data, f, t],
  )
  const head = [
    t('fin.common.date'),
    t('fin.common.number'),
    t('fin.journal.source'),
    t('fin.journal.memo'),
    t('fin.common.debit'),
    t('fin.common.credit'),
    t('fin.common.balance'),
  ]
  const lines = (r: LedgerPage) => [
    ['', '', '', t('fin.statements.openingBalance'), '', '', r.opening],
    ...r.data.map((l) => [
      l.date,
      l.number,
      t(`fin.source.${l.source}`),
      l.memo,
      l.debit || '',
      l.credit || '',
      l.balance,
    ]),
    ['', '', '', t('fin.statements.closingBalance'), r.totalDebit, r.totalCredit, r.closing],
  ]
  const r = ledger.data

  return (
    <Card className="overflow-hidden">
      <Toolbar
        disabled={!r}
        onExport={() =>
          r && downloadRows(`ledger-${r.account.code}-${period.from}-${period.to}`, head, lines(r))
        }
        onPrint={() =>
          r &&
          printA4(
            <PrintSheet
              title={`${t('fin.statements.ledger')} — ${r.account.code} ${f.pick(r.account.nameEn, r.account.nameAr)}`}
              subtitle={`${f.date(period.from)} – ${f.date(period.to)}`}
            >
              <PrintTable
                head={head}
                numeric={[4, 5, 6]}
                rows={lines(r).map((l) =>
                  l.map((c, i) => (i >= 4 && typeof c === 'number' ? f.money(c) : c)),
                )}
              />
            </PrintSheet>,
          )
        }
      >
        <Combobox
          value={accountId}
          onChange={onAccount}
          options={options}
          placeholder={t('fin.journal.chooseAccount')}
          searchPlaceholder={t('fin.accounts.search')}
          aria-label={t('fin.journal.account')}
          className="w-72"
        />
        <PeriodControl value={period} onChange={onPeriod} />
      </Toolbar>
      {!accountId ? (
        <EmptyState icon={BookOpen} title={t('fin.statements.pickAccount')} />
      ) : ledger.isPending ? (
        <Loading />
      ) : ledger.isError ? (
        <ErrorState error={ledger.error} onRetry={() => void ledger.refetch()} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label={t('fin.statements.ledger')}>
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  {head.map((h, i) => (
                    <th
                      key={h}
                      className={cn('px-3 py-2 font-medium', i >= 4 ? 'text-end' : 'text-start')}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                <tr className="bg-muted/20 font-medium">
                  <td className="px-3 py-1.5" colSpan={6}>
                    {t('fin.statements.openingBalance')}
                  </td>
                  <td className="num px-3 py-1.5 text-end">{f.money(ledger.data.opening)}</td>
                </tr>
                {ledger.data.data.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">
                      {t('fin.statements.noActivity')}
                    </td>
                  </tr>
                ) : (
                  ledger.data.data.map((l) => (
                    <tr key={l.id} className="hover:bg-muted/30">
                      <td className="whitespace-nowrap px-3 py-1.5">{f.date(l.date)}</td>
                      <td className="num whitespace-nowrap px-3 py-1.5">{l.number}</td>
                      <td className="px-3 py-1.5">
                        <SourceBadge source={l.source} />
                      </td>
                      <td className="px-3 py-1.5">
                        <span className="line-clamp-1">{l.memo}</span>
                      </td>
                      <td className="num whitespace-nowrap px-3 py-1.5 text-end">
                        {l.debit ? f.money(l.debit) : ''}
                      </td>
                      <td className="num whitespace-nowrap px-3 py-1.5 text-end">
                        {l.credit ? f.money(l.credit) : ''}
                      </td>
                      <td
                        className={cn(
                          'num whitespace-nowrap px-3 py-1.5 text-end',
                          l.balance < 0 && 'text-destructive',
                        )}
                      >
                        {f.money(l.balance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="border-t-2 bg-muted/30 font-semibold">
                <tr>
                  <td className="px-3 py-2" colSpan={4}>
                    {t('fin.statements.closingBalance')}
                  </td>
                  <td className="num px-3 py-2 text-end">{f.money(ledger.data.totalDebit)}</td>
                  <td className="num px-3 py-2 text-end">{f.money(ledger.data.totalCredit)}</td>
                  <td className="num px-3 py-2 text-end">{f.money(ledger.data.closing)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {ledger.data.meta.pageCount > 1 && (
            <div className="flex items-center justify-end gap-2 border-t p-3 text-sm">
              <span className="text-muted-foreground">
                {t('fin.common.pageOf', {
                  page: ledger.data.meta.page,
                  total: ledger.data.meta.pageCount,
                })}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                disabled={page <= 1}
                aria-label={t('fin.common.previousPage')}
                onClick={() => onPage(page - 1)}
              >
                <ChevronLeft className="rtl:rotate-180" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                disabled={page >= ledger.data.meta.pageCount}
                aria-label={t('fin.common.nextPage')}
                onClick={() => onPage(page + 1)}
              >
                <ChevronRight className="rtl:rotate-180" />
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  )
}
