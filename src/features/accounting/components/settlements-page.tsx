import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { BadgePercent, CheckCheck, Clock, HandCoins, TrendingDown, Truck } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import {
  DataTable,
  type FilterDef,
  RowActions,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { applyFieldErrors, onBoError } from '@/features/inventory/api/bo-cache'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { cn } from '@/lib/utils'
import {
  fetchAllSettlements,
  useReceiveSettlement,
  useSettlements,
  useSettlementSummary,
} from '../api/use-accounting'
import {
  aggregatorList,
  SETTLEMENT_STATUSES,
  type SettlementReceiveValues,
  settlementReceiveSchema,
  type SettlementRow,
  type SettlementStatus,
} from '../schemas/accounting.schema'
import { AccountingTabs, todayIso, useActiveBranch } from './finance-ui'

const routeApi = getRouteApi('/_app/accounting/settlements')
const DEFAULT_SORT: SortingState = [{ id: 'from', desc: true }]

const STATUS_TONE: Record<SettlementStatus, string> = {
  pending: 'border-warning/50 bg-warning/10',
  matched: 'border-success/50 bg-success/10',
  short: 'border-destructive/50 bg-destructive/10 text-destructive',
  over: 'border-primary/40 bg-primary/5 text-primary',
}

/** Weekly payouts from delivery platforms against what their orders should bring in. */
export function SettlementsPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const branchId = useActiveBranch()
  const branches = useBranchOptions()
  const summary = useSettlementSummary(branchId)
  const [receiving, setReceiving] = useState<SettlementRow | null>(null)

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
        id: 'status',
        label: t('fin.common.status'),
        type: 'multiSelect',
        options: SETTLEMENT_STATUSES.map((s) => ({ value: s, label: t(`fin.settlement.${s}`) })),
      },
      {
        id: 'aggregator',
        label: t('fin.settlement.platform'),
        type: 'multiSelect',
        options: aggregatorList.map((a) => ({ value: a, label: t(`fin.aggregator.${a}`) })),
      },
      {
        id: 'branchId',
        label: t('fin.common.branch'),
        type: 'multiSelect',
        options: (branches.data ?? []).map((b) => ({ value: b.id, label: f.localized(b) })),
      },
      { id: 'from', label: t('fin.settlement.week'), type: 'dateRange' },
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
  const query = useSettlements(toListQuery(state))

  const columns = useMemo<ColumnDef<SettlementRow>[]>(
    () => [
      {
        id: 'from',
        accessorKey: 'from',
        header: t('fin.settlement.week'),
        meta: { label: t('fin.settlement.week'), filterId: 'from' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {f.date(row.original.from)} – {f.date(row.original.to)}
          </span>
        ),
      },
      {
        id: 'aggregator',
        accessorFn: (s) => t(`fin.aggregator.${s.aggregator}`),
        enableSorting: false,
        header: t('fin.settlement.platform'),
        meta: { label: t('fin.settlement.platform'), filterId: 'aggregator' },
        cell: ({ row }) => (
          <span className="font-medium">{t(`fin.aggregator.${row.original.aggregator}`)}</span>
        ),
      },
      {
        id: 'branchId',
        accessorFn: (s) => branchName(s.branchId),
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
        id: 'orders',
        accessorKey: 'orders',
        enableSorting: false,
        header: t('fin.settlement.orders'),
        meta: { label: t('fin.settlement.orders'), align: 'end' },
        cell: ({ row }) => <span className="num">{row.original.orders}</span>,
      },
      {
        id: 'gross',
        accessorKey: 'gross',
        header: t('fin.settlement.gross'),
        meta: { label: t('fin.settlement.gross'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap">{f.money(row.original.gross)}</span>
        ),
      },
      {
        id: 'commission',
        accessorKey: 'commission',
        enableSorting: false,
        header: t('fin.settlement.commission'),
        meta: { label: t('fin.settlement.commission'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap text-muted-foreground">
            {f.money(row.original.commission)} · {f.pct(row.original.commissionRate * 100, 0)}
          </span>
        ),
      },
      {
        id: 'expected',
        accessorKey: 'expected',
        header: t('fin.settlement.expected'),
        meta: { label: t('fin.settlement.expected'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap font-medium">
            {f.money(row.original.expected)}
          </span>
        ),
      },
      {
        id: 'received',
        accessorKey: 'received',
        header: t('fin.settlement.received'),
        meta: { label: t('fin.settlement.received'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap">
            {row.original.received === null ? '—' : f.money(row.original.received)}
          </span>
        ),
      },
      {
        id: 'difference',
        accessorKey: 'difference',
        header: t('fin.settlement.difference'),
        meta: { label: t('fin.settlement.difference'), align: 'end' },
        cell: ({ row }) => {
          const d = row.original.difference
          return (
            <span
              className={cn('num whitespace-nowrap', d !== null && d < 0 && 'text-destructive')}
            >
              {d === null || d === 0 ? '—' : f.signed(d)}
            </span>
          )
        },
      },
      {
        id: 'status',
        accessorFn: (s) => t(`fin.settlement.${s.status}`),
        enableSorting: false,
        header: t('fin.common.status'),
        meta: { label: t('fin.common.status'), filterId: 'status' },
        cell: ({ row }) => (
          <Badge
            variant="outline"
            className={cn('whitespace-nowrap font-normal', STATUS_TONE[row.original.status])}
          >
            {t(`fin.settlement.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'reference',
        accessorKey: 'reference',
        enableSorting: false,
        header: t('fin.journal.reference'),
        meta: { label: t('fin.journal.reference') },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap text-muted-foreground">
            {row.original.reference || '—'}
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
                label: t('fin.settlement.record'),
                icon: HandCoins,
                permission: 'accounting.edit',
                hidden: row.original.status !== 'pending',
                onSelect: () => setReceiving(row.original),
              },
            ]}
          />
        ),
      },
    ],
    [t, f, branchName],
  )

  const s = summary.data
  return (
    <>
      <PageHeader
        title={t('nav.accounting')}
        description={t('fin.settlement.description')}
        breadcrumbs={[
          { label: t('nav.accounting'), to: '/accounting' },
          { label: t('fin.tabs.settlements') },
        ]}
      >
        <AccountingTabs active="settlements" />
      </PageHeader>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          loading={summary.isPending}
          label={t('fin.settlement.pendingLabel')}
          value={f.money(s?.pending.expected ?? 0)}
          icon={Clock}
          footer={t('fin.settlement.payouts', { count: s?.pending.count ?? 0 })}
        />
        <StatCard
          loading={summary.isPending}
          label={t('fin.settlement.shortLabel')}
          value={f.money(s?.short.difference ?? 0)}
          icon={TrendingDown}
          footer={t('fin.settlement.payouts', { count: s?.short.count ?? 0 })}
        />
        <StatCard
          loading={summary.isPending}
          label={t('fin.settlement.matchedLabel')}
          value={f.num(s?.matched.count ?? 0, 0)}
          icon={CheckCheck}
          footer={t('fin.settlement.overNote', { count: s?.over.count ?? 0 })}
        />
        <StatCard
          loading={summary.isPending}
          label={t('fin.settlement.commissionLabel')}
          value={f.money(s?.commission ?? 0)}
          icon={BadgePercent}
        />
      </div>

      <DataTable
        tableId="aggregator-settlements"
        ariaLabel={t('fin.tabs.settlements')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(r) => r.id}
        filters={filters}
        searchPlaceholder={t('fin.settlement.search')}
        defaultHiddenColumns={['reference', 'orders']}
        emptyState={{ icon: Truck, title: t('fin.settlement.empty') }}
        exportOptions={{
          fileName: 'aggregator-settlements',
          fetchAll: (st) => fetchAllSettlements(toListQuery(st)),
        }}
      />

      <ReceiveDialog row={receiving} onClose={() => setReceiving(null)} />
    </>
  )
}

function ReceiveDialog({ row, onClose }: { row: SettlementRow | null; onClose: () => void }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const receive = useReceiveSettlement()
  const form = useForm<SettlementReceiveValues>({ resolver: zodResolver(settlementReceiveSchema) })

  useEffect(() => {
    if (row) form.reset({ amount: row.expected, date: todayIso(), reference: '' })
  }, [row]) // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = form.handleSubmit((values) => {
    if (!row) return
    receive.mutate(
      { id: row.id, values },
      {
        onSuccess: (r) => {
          toast.success(t('fin.settlement.recorded', { status: t(`fin.settlement.${r.status}`) }))
          onClose()
        },
        onError: (e) => {
          if (!applyFieldErrors(e, form.setError)) onBoError(e)
        },
      },
    )
  })

  return (
    <Dialog open={row !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('fin.settlement.record')}</DialogTitle>
              <DialogDescription>
                {row &&
                  t('fin.settlement.recordDescription', {
                    platform: t(`fin.aggregator.${row.aggregator}`),
                    from: f.date(row.from),
                    to: f.date(row.to),
                    expected: f.money(row.expected),
                  })}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.settlement.received')}</FormLabel>
                    <FormControl>
                      <Input
                        inputMode="decimal"
                        className="num text-end"
                        value={field.value ?? ''}
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.common.date')}</FormLabel>
                    <FormControl>
                      <Input type="date" className="num" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="reference"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('fin.settlement.payoutReference')}</FormLabel>
                  <FormControl>
                    <Input maxLength={40} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={receive.isPending}>
                {t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
