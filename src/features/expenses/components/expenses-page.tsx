import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import {
  BadgeDollarSign,
  CalendarClock,
  Coins,
  Paperclip,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Trash2,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ColumnChart, HBarChart } from '@/components/back-office/charts'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import {
  DataTable,
  type FilterDef,
  RowActions,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  type Period,
  PeriodControl,
  periodPreset,
  useActiveBranch,
} from '@/features/accounting/components/finance-ui'
import { onBoError } from '@/features/inventory/api/bo-cache'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { useVatSettings } from '@/features/vat/api/use-vat'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { usePermission } from '@/hooks/use-permission'
import {
  fetchAllExpenses,
  useDeleteExpense,
  useExpenses,
  useExpenseSummary,
  useRunRecurring,
} from '../api/use-expenses'
import {
  EXPENSE_CATEGORIES,
  EXPENSE_METHODS,
  type ExpenseRow,
  PAID_FROM,
} from '../schemas/expense.schema'
import { ExpenseSheet } from './expense-sheet'
import { RecurringSheet } from './recurring-sheet'

const routeApi = getRouteApi('/_app/expenses')
const DEFAULT_SORT: SortingState = [{ id: 'date', desc: true }]

/** Section 10 — operating expenses with receipts, recurring bills and a by-category view. */
export function ExpensesPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const branchId = useActiveBranch()
  const branches = useBranchOptions()
  const vat = useVatSettings()
  const confirm = useConfirm()
  const remove = useDeleteExpense()
  const run = useRunRecurring()
  const [period, setPeriod] = useState<Period>(() => periodPreset('last90'))
  const [sheet, setSheet] = useState<{ open: boolean; expense: ExpenseRow | null }>({
    open: false,
    expense: null,
  })
  const [recurringOpen, setRecurringOpen] = useState(false)
  // Command palette "Add expense" (?new=1)
  useCreateIntent(() => setSheet({ open: true, expense: null }), usePermission('expenses.create'))
  const summary = useExpenseSummary({ ...period, branchId })

  const branchName = useCallback(
    (id: string) => {
      const b = branches.data?.find((x) => x.id === id)
      return b ? f.localized(b) : id
    },
    [branches.data, f],
  )

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'category',
        label: t('fin.expenses.category'),
        type: 'multiSelect',
        options: EXPENSE_CATEGORIES.map((c) => ({
          value: c,
          label: t(`fin.expenseCategory.${c}`),
        })),
      },
      {
        id: 'branchId',
        label: t('fin.common.branch'),
        type: 'multiSelect',
        options: (branches.data ?? []).map((b) => ({ value: b.id, label: f.localized(b) })),
      },
      {
        id: 'method',
        label: t('fin.expenses.method'),
        type: 'multiSelect',
        options: EXPENSE_METHODS.map((m) => ({ value: m, label: t(`fin.method.${m}`) })),
      },
      {
        id: 'paidFrom',
        label: t('fin.expenses.paidFrom'),
        type: 'select',
        options: PAID_FROM.map((p) => ({ value: p, label: t(`fin.paidFrom.${p}`) })),
      },
      { id: 'date', label: t('fin.common.date'), type: 'dateRange' },
      { id: 'total', label: t('fin.common.total'), type: 'numberRange', unit: 'AED' },
    ],
    [t, f, branches.data],
  )
  const onSearchChange = useCallback(
    (next: TableSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  const [state, setState] = useTableUrlState({
    search,
    onSearchChange,
    filters,
    defaultSort: DEFAULT_SORT,
  })
  const query = useExpenses(toListQuery(state))

  const onDelete = useCallback(
    async (e: ExpenseRow) => {
      const ok = await confirm({
        title: t('fin.expenses.deleteTitle', { number: e.number }),
        description: t('fin.expenses.deleteDescription'),
        confirmLabel: t('common.delete'),
        destructive: true,
      })
      if (ok)
        remove.mutate(e.id, {
          onSuccess: () => toast.success(t('fin.expenses.deleted', { number: e.number })),
          onError: onBoError,
        })
    },
    [confirm, remove, t],
  )

  const columns = useMemo<ColumnDef<ExpenseRow>[]>(
    () => [
      {
        id: 'date',
        accessorKey: 'date',
        header: t('fin.common.date'),
        meta: { label: t('fin.common.date'), filterId: 'date' },
        cell: ({ row }) => <span className="whitespace-nowrap">{f.date(row.original.date)}</span>,
      },
      {
        id: 'number',
        accessorKey: 'number',
        header: t('fin.common.number'),
        meta: { label: t('fin.common.number') },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap text-muted-foreground">{row.original.number}</span>
        ),
      },
      {
        id: 'description',
        accessorKey: 'description',
        enableSorting: false,
        enableHiding: false,
        header: t('fin.common.description'),
        meta: { label: t('fin.common.description'), headerClassName: 'min-w-56' },
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-medium">
              <span className="line-clamp-1">{row.original.description}</span>
              {row.original.receipt && (
                <Paperclip
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-label={t('fin.expenses.hasReceipt')}
                />
              )}
              {row.original.recurringId && (
                <Repeat
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-label={t('fin.expenses.fromRecurring')}
                />
              )}
            </div>
            <div className="line-clamp-1 text-xs text-muted-foreground">{row.original.vendor}</div>
          </div>
        ),
      },
      {
        id: 'category',
        accessorFn: (e) => t(`fin.expenseCategory.${e.category}`),
        header: t('fin.expenses.category'),
        meta: { label: t('fin.expenses.category'), filterId: 'category' },
        cell: ({ row }) => (
          <Badge variant="outline" className="whitespace-nowrap font-normal">
            {t(`fin.expenseCategory.${row.original.category}`)}
          </Badge>
        ),
      },
      {
        id: 'branchId',
        accessorFn: (e) => branchName(e.branchId),
        enableSorting: false,
        header: t('fin.common.branch'),
        meta: { label: t('fin.common.branch'), filterId: 'branchId' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {branchName(row.original.branchId)}
          </span>
        ),
      },
      {
        id: 'method',
        accessorFn: (e) => t(`fin.method.${e.method}`),
        enableSorting: false,
        header: t('fin.expenses.method'),
        meta: { label: t('fin.expenses.method'), filterId: 'method' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {t(`fin.method.${row.original.method}`)}
            {row.original.paidFrom === 'cashDrawer' && ` · ${t('fin.paidFrom.cashDrawer')}`}
          </span>
        ),
      },
      {
        id: 'amount',
        accessorKey: 'amount',
        header: t('fin.common.net'),
        meta: { label: t('fin.common.net'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap">{f.money(row.original.amount)}</span>
        ),
      },
      {
        id: 'vat',
        accessorKey: 'vat',
        header: t('fin.common.vat'),
        meta: { label: t('fin.common.vat'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap text-muted-foreground">
            {f.money(row.original.vat)}
          </span>
        ),
      },
      {
        id: 'total',
        accessorKey: 'total',
        header: t('fin.common.total'),
        meta: { label: t('fin.common.total'), align: 'end', filterId: 'total' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap font-medium">{f.money(row.original.total)}</span>
        ),
      },
      {
        id: 'createdBy',
        accessorKey: 'createdByName',
        enableSorting: false,
        header: t('fin.common.createdBy'),
        meta: { label: t('fin.common.createdBy') },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {row.original.createdByName || '—'}
          </span>
        ),
      },
      {
        id: 'actions',
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">{t('common.actions')}</span>,
        meta: { fixed: true, align: 'end' },
        cell: ({ row }) => (
          <RowActions
            label={t('common.actions')}
            actions={[
              {
                label: t('common.edit'),
                icon: Pencil,
                permission: 'expenses.edit',
                onSelect: () => setSheet({ open: true, expense: row.original }),
              },
              {
                label: t('common.delete'),
                icon: Trash2,
                permission: 'expenses.delete',
                destructive: true,
                separator: true,
                onSelect: () => void onDelete(row.original),
              },
            ]}
          />
        ),
      },
    ],
    [t, f, branchName, onDelete],
  )

  const s = summary.data
  const top = s?.byCategory[0]
  const categoryData = (s?.byCategory ?? []).map((c) => ({
    key: c.category,
    label: t(`fin.expenseCategory.${c.category}`),
    value: c.amount,
    title: `${t(`fin.expenseCategory.${c.category}`)} · ${f.pct(c.share)}`,
  }))
  const monthData = (s?.byMonth ?? []).map((m) => ({
    key: m.month,
    label: f.date(`${m.month}-01`).replace(/^\d+\s*/, ''),
    value: m.amount,
  }))

  return (
    <>
      <PageHeader
        title={t('nav.expenses')}
        description={t('fin.expenses.description')}
        actions={
          <>
            <Button variant="outline" onClick={() => setRecurringOpen(true)}>
              <Repeat />
              {t('fin.recurring.title')}
            </Button>
            <Can permission="expenses.create">
              <Button onClick={() => setSheet({ open: true, expense: null })}>
                <Plus />
                {t('fin.expenses.add')}
              </Button>
            </Can>
          </>
        }
      />

      {(s?.dueRecurring ?? 0) > 0 && (
        <Card
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 border-warning/50 bg-warning/5 p-4"
        >
          <div className="flex items-center gap-3">
            <CalendarClock className="size-5 text-warning" aria-hidden />
            <p className="text-sm">
              {t('fin.recurring.dueBanner', { count: s?.dueRecurring ?? 0 })}
            </p>
          </div>
          <Can permission="expenses.create">
            <Button
              size="sm"
              loading={run.isPending}
              onClick={() =>
                run.mutate(undefined, {
                  onSuccess: (r) =>
                    toast.success(
                      t('fin.recurring.generated', { count: r.created, total: f.money(r.total) }),
                    ),
                  onError: onBoError,
                })
              }
            >
              {t('fin.recurring.generateNow')}
            </Button>
          </Can>
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{t('fin.expenses.overview')}</h2>
        <PeriodControl value={period} onChange={setPeriod} />
      </div>

      {summary.isError ? (
        <Card className="mb-6">
          <ErrorState compact error={summary.error} onRetry={() => void summary.refetch()} />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              loading={summary.isPending}
              label={t('fin.expenses.totalNet')}
              value={f.money(s?.amount ?? 0)}
              icon={BadgeDollarSign}
              footer={t('fin.expenses.countLabel', { count: s?.count ?? 0 })}
            />
            <StatCard
              loading={summary.isPending}
              label={t('fin.expenses.vatRecoverable')}
              value={f.money(s?.vat ?? 0)}
              icon={Receipt}
            />
            <StatCard
              loading={summary.isPending}
              label={t('fin.expenses.totalPaid')}
              value={f.money(s?.total ?? 0)}
              icon={Coins}
            />
            <StatCard
              loading={summary.isPending}
              label={t('fin.expenses.topCategory')}
              value={top ? t(`fin.expenseCategory.${top.category}`) : '—'}
              icon={Repeat}
              footer={top ? `${f.money(top.amount)} · ${f.pct(top.share)}` : undefined}
            />
          </div>

          <div className="mb-6 grid gap-6 xl:grid-cols-2">
            <Card className="p-5">
              <h3 className="mb-3 text-sm font-semibold">{t('fin.expenses.byCategory')}</h3>
              {summary.isPending ? (
                <Skeleton className="h-56 w-full" />
              ) : categoryData.length === 0 ? (
                <p className="py-16 text-center text-sm text-muted-foreground">
                  {t('fin.expenses.noneInPeriod')}
                </p>
              ) : (
                <HBarChart
                  data={categoryData}
                  label={t('fin.expenses.byCategory')}
                  format={(n) => f.money(n)}
                  axisFormat={(n) => f.num(n, 0)}
                />
              )}
            </Card>
            <Card className="p-5">
              <h3 className="mb-3 text-sm font-semibold">{t('fin.expenses.byMonth')}</h3>
              {summary.isPending ? (
                <Skeleton className="h-56 w-full" />
              ) : monthData.length === 0 ? (
                <p className="py-16 text-center text-sm text-muted-foreground">
                  {t('fin.expenses.noneInPeriod')}
                </p>
              ) : (
                <ColumnChart
                  data={monthData}
                  label={t('fin.expenses.byMonth')}
                  format={(n) => f.money(n)}
                  axisFormat={(n) => f.num(n, 0)}
                  height={240}
                />
              )}
            </Card>
          </div>
        </>
      )}

      <DataTable
        tableId="expenses"
        ariaLabel={t('fin.expenses.listTitle')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(e) => e.id}
        filters={filters}
        searchPlaceholder={t('fin.expenses.search')}
        onRowClick={(e) => setSheet({ open: true, expense: e })}
        defaultHiddenColumns={['createdBy', 'number']}
        emptyState={{
          icon: Receipt,
          title: t('fin.expenses.emptyTitle'),
          description: t('fin.expenses.emptyDescription'),
        }}
        exportOptions={{
          fileName: 'expenses',
          fetchAll: (st) => fetchAllExpenses(toListQuery(st)),
        }}
      />

      <ExpenseSheet
        open={sheet.open}
        onOpenChange={(open) => setSheet((cur) => ({ ...cur, open }))}
        expense={sheet.expense}
        defaultBranchId={branchId}
        defaultVatRate={vat.data?.rate}
      />
      <RecurringSheet
        open={recurringOpen}
        onOpenChange={setRecurringOpen}
        defaultBranchId={branchId}
      />
    </>
  )
}
