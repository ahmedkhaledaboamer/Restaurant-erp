import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import {
  Bookmark,
  CalendarClock,
  ChevronDown,
  FileSearch,
  Printer,
  Save,
  ShieldX,
  Star,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { setActiveBranch } from '@/app/ui-slice'
import { PrintSheet, PrintTable, printA4 } from '@/components/back-office/print-sheet'
import { DataTable, type TableQueryState } from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { todayIso } from '@/features/accounting/components/finance-ui'
import { PeriodFilters, type PeriodPatch } from '@/features/dashboard/components/period-filters'
import { resolvePeriod } from '@/features/dashboard/lib/dashboard'
import { useShiftReport } from '@/features/shifts/api/use-shifts'
import { ShiftReportView } from '@/features/shifts/components/shift-report'
import { usePermission, usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import {
  columnTotals,
  filterAndSort,
  isNumericKind,
  pageRows,
  type ReportColumn,
} from '../lib/report-engine'
import { reportPrefs, type ReportViewParams, useReportPrefs } from '../lib/report-store'
import { type AnyReport, findReport, type ReportParams } from '../lib/registry'
import { ReportChart } from './report-chart'
import { SaveViewDialog, ScheduleDialog } from './report-dialogs'
import { type ReportFormatter, useReportCtx } from './use-report-ctx'

const routeApi = getRouteApi('/_app/reports/$reportId')

/** /reports/$reportId — any report of the catalogue, rendered by the generic viewer. */
export function ReportPage() {
  const { reportId } = routeApi.useParams()
  const can = usePermissions()
  const x = useReportCtx()
  const report = findReport(reportId)

  if (!report || (report.permission && !can(report.permission))) {
    return (
      <>
        <PageHeader
          title={x.t('rep.title')}
          breadcrumbs={[{ label: x.t('rep.title'), to: '/reports' }]}
        />
        <Card>
          <EmptyState
            icon={report ? ShieldX : FileSearch}
            title={x.t(report ? 'rep.viewer.noAccess' : 'rep.viewer.notFound')}
            description={x.t(report ? 'rep.viewer.noAccessHint' : 'rep.viewer.notFoundHint')}
            action={
              <Button asChild variant="outline">
                <Link to="/reports">{x.t('rep.viewer.backToLibrary')}</Link>
              </Button>
            }
          />
        </Card>
      </>
    )
  }
  // Keyed so table state resets when moving between reports
  return <ReportView key={report.id} report={report} x={x} />
}

function ReportView({ report, x }: { report: AnyReport; x: ReportFormatter }) {
  const { t } = x
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const dispatch = useAppDispatch()
  const prefs = useReportPrefs()
  const canExport = usePermission('reports.export')
  const activeBranch = useAppSelector((s) => s.ui.activeBranchId)
  const today = todayIso()
  const hasPeriod = report.period !== 'none'
  const hasBranch = report.branch !== false
  const { preset, ...period } = hasPeriod
    ? resolvePeriod(search, today, 'last30')
    : { preset: 'today', from: today, to: today }
  const branchId = hasBranch ? activeBranch : null
  const title = t(`rep.r.${report.id}.title`)
  const favourite = prefs.favourites.includes(report.id)
  const views = prefs.views.filter((v) => v.reportId === report.id)

  // Per-branch reports need the branch list before they can load
  const needsBranches = !!report.perBranch && !branchId
  const params: ReportParams = { ...period, branchId, branchIds: x.branchIds, today }
  const query = useQuery({
    queryKey: [
      'report',
      report.id,
      period.from,
      period.to,
      branchId,
      needsBranches ? x.branchIds : null,
    ],
    queryFn: ({ signal }) => report.load({ ...params, signal }),
    placeholderData: keepPreviousData,
    enabled: !needsBranches || x.branchIds.length > 0,
  })

  const columns = useMemo(() => report.columns(x), [report, x])
  const rows = useMemo(
    () => (query.data === undefined ? [] : report.rows(query.data, x)),
    [report, query.data, x],
  )
  const [state, setState] = useState<TableQueryState>({
    page: 1,
    pageSize: 20,
    sorting: report.defaultSort ? [report.defaultSort] : [],
    q: '',
    filters: {},
  })
  const page = useMemo(() => pageRows(rows, columns, state), [rows, columns, state])
  const totals = useMemo(() => columnTotals(rows, columns), [rows, columns])
  const chart = query.data === undefined ? null : (report.chart?.(query.data, rows, x) ?? null)
  const kpis = query.data === undefined ? [] : (report.kpis?.(query.data, rows) ?? [])

  const columnDefs = useMemo<ColumnDef<unknown>[]>(
    () =>
      columns.map((c) => ({
        id: c.key,
        accessorFn: (r) => c.value(r),
        header: t(`rep.col.${c.key}`),
        enableSorting: report.sortable !== false,
        meta: {
          label: t(`rep.col.${c.key}`),
          align: isNumericKind(c.kind) ? 'end' : 'start',
          exportValue: (r: unknown) => c.value(r),
        },
        cell: ({ row }) => <Cell column={c} row={row.original} x={x} />,
      })),
    [columns, report.sortable, t, x],
  )

  const viewParams: ReportViewParams = {
    range: preset,
    from: preset === 'custom' ? period.from : undefined,
    to: preset === 'custom' ? period.to : undefined,
    branchId,
  }
  const applyView = (p: ReportViewParams) => {
    if (hasBranch) dispatch(setActiveBranch(p.branchId))
    void navigate({ search: { range: p.range as never, from: p.from, to: p.to }, replace: true })
  }
  const setSearch = (patch: PeriodPatch) =>
    void navigate({ search: (cur) => ({ ...cur, ...patch }) as never, replace: true })

  const [saveOpen, setSaveOpen] = useState(false)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [shiftId, setShiftId] = useState<string | null>(null)

  const print = () => {
    const all = filterAndSort(rows, columns, state)
    const visible = columns
    const numeric = visible.flatMap((c, i) => (isNumericKind(c.kind) ? [i] : []))
    const hasTotals = visible.some((c) => c.key in totals)
    void printA4(
      <PrintSheet
        title={title}
        subtitle={t(`rep.r.${report.id}.desc`)}
        meta={[
          {
            label: t('rep.viewer.period'),
            value: hasPeriod
              ? `${x.f.date(period.from)} – ${x.f.date(period.to)}`
              : t('dash.filters.asOf', { date: x.f.date(today) }),
          },
          { label: t('rep.viewer.branch'), value: x.branchName(branchId) },
        ]}
        footer={
          kpis.length ? (
            <dl className="grid grid-cols-4 gap-2">
              {kpis.map((k) => (
                <div key={k.key} className="border border-neutral-300 p-1.5">
                  <dt className="text-neutral-600">{t(`rep.kpi.${k.key}`)}</dt>
                  <dd className="num font-semibold">{x.format(k.format, k.value)}</dd>
                </div>
              ))}
            </dl>
          ) : undefined
        }
      >
        <PrintTable
          head={visible.map((c) => t(`rep.col.${c.key}`))}
          numeric={numeric}
          rows={all.map((r) => visible.map((c) => x.format(c.kind, c.value(r))))}
          foot={
            hasTotals
              ? [
                  visible.map((c, i) =>
                    c.key in totals
                      ? x.format(c.kind, totals[c.key] ?? null)
                      : i === 0
                        ? t('rep.total')
                        : '',
                  ),
                ]
              : undefined
          }
        />
      </PrintSheet>,
    )
  }

  const Icon = report.icon
  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={[{ label: t('rep.title'), to: '/reports' }, { label: title }]}
        leading={
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-5" aria-hidden />
          </span>
        }
        description={t(`rep.r.${report.id}.desc`)}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-pressed={favourite}
              aria-label={t(favourite ? 'rep.library.unfavourite' : 'rep.library.favourite')}
              title={t(favourite ? 'rep.library.unfavourite' : 'rep.library.favourite')}
              onClick={() => reportPrefs.toggleFavourite(report.id)}
            >
              <Star className={cn('size-4', favourite && 'fill-gold text-gold')} aria-hidden />
            </Button>
            {views.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    <Bookmark className="size-4" aria-hidden />
                    {t('rep.views.title')}
                    <ChevronDown className="size-3.5 opacity-60" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>{t('rep.views.title')}</DropdownMenuLabel>
                  {views.map((v) => (
                    <DropdownMenuItem key={v.id} onSelect={() => applyView(v.params)}>
                      {v.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button variant="outline" onClick={() => setSaveOpen(true)}>
              <Save className="size-4" aria-hidden />
              {t('rep.views.saveShort')}
            </Button>
            {canExport && (
              <>
                <Button variant="outline" onClick={() => setScheduleOpen(true)}>
                  <CalendarClock className="size-4" aria-hidden />
                  {t('rep.schedule.short')}
                </Button>
                <Button variant="outline" onClick={print} disabled={query.isPending}>
                  <Printer className="size-4" aria-hidden />
                  {t('rep.viewer.print')}
                </Button>
              </>
            )}
          </div>
        }
      />

      <PeriodFilters
        mode={hasPeriod ? 'range' : 'none'}
        preset={preset}
        period={period}
        today={today}
        branch={hasBranch}
        onChange={setSearch}
      />

      {query.isError && query.data === undefined ? (
        <Card>
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        </Card>
      ) : (
        <div className="space-y-6">
          {(query.isPending || kpis.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {query.isPending
                ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[74px]" />)
                : kpis.map((k) => (
                    <Card key={k.key} className="p-4">
                      <div className="text-xs text-muted-foreground">{t(`rep.kpi.${k.key}`)}</div>
                      <div className="num mt-1 text-xl font-semibold">
                        {x.format(k.format, k.value)}
                      </div>
                    </Card>
                  ))}
            </div>
          )}

          {report.chart && (
            <Card className="min-w-0 p-5">
              {query.isPending ? (
                <Skeleton className="h-64 w-full" />
              ) : chart && rows.length > 0 ? (
                <ReportChart spec={chart} label={title} x={x} />
              ) : (
                <EmptyState compact title={t('dash.noData')} description={t('dash.noDataHint')} />
              )}
            </Card>
          )}

          <DataTable<unknown>
            tableId={`report-${report.id}`}
            ariaLabel={title}
            columns={columnDefs}
            query={{
              data: query.data === undefined ? undefined : page,
              isPending: query.isPending,
              isFetching: query.isFetching,
              isError: query.isError,
              error: query.error,
              // The table only calls refetch to retry; it never reads the result
              refetch: query.refetch as never,
              isRefetching: query.isRefetching,
            }}
            state={state}
            onStateChange={setState}
            getRowId={(r) => report.rowId(r)}
            searchPlaceholder={t('rep.viewer.search')}
            defaultHiddenColumns={columns.filter((c) => c.hidden).map((c) => c.key)}
            onRowClick={
              report.rowAction === 'shiftReport' ? (r) => setShiftId(report.rowId(r)) : undefined
            }
            emptyState={{
              icon: FileSearch,
              title: t('dash.noData'),
              description: t('dash.noDataHint'),
            }}
            exportOptions={
              canExport
                ? {
                    fileName: `${report.id}-${period.from}-${period.to}`,
                    fetchAll: async (s) => filterAndSort(rows, columns, s),
                  }
                : undefined
            }
          />

          {Object.keys(totals).length > 0 && rows.length > 0 && (
            <Card className="p-4">
              <h2 className="mb-2 text-sm font-semibold">{t('rep.totals')}</h2>
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
                {columns
                  .filter((c) => c.key in totals)
                  .map((c) => (
                    <div key={c.key} className="flex items-baseline justify-between gap-3">
                      <dt className="text-sm text-muted-foreground">{t(`rep.col.${c.key}`)}</dt>
                      <dd className="num font-semibold">
                        {x.format(c.kind, totals[c.key] ?? null)}
                      </dd>
                    </div>
                  ))}
              </dl>
            </Card>
          )}
        </div>
      )}

      <SaveViewDialog
        open={saveOpen}
        onOpenChange={setSaveOpen}
        reportId={report.id}
        reportTitle={title}
        params={viewParams}
      />
      <ScheduleDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        reportId={report.id}
        reportTitle={title}
        params={viewParams}
      />
      <ShiftReportDialog shiftId={shiftId} onClose={() => setShiftId(null)} />
    </>
  )
}

function Cell({
  column,
  row,
  x,
}: {
  column: ReportColumn<unknown>
  row: unknown
  x: ReportFormatter
}) {
  const v = column.value(row)
  const text = x.format(column.kind, v)
  if (!isNumericKind(column.kind))
    return (
      <span
        className={cn(column.kind !== 'text' && 'whitespace-nowrap', 'block max-w-md truncate')}
      >
        {text}
      </span>
    )
  const negative = typeof v === 'number' && v < 0 && column.kind === 'money'
  return (
    <span className={cn('num block whitespace-nowrap text-end', negative && 'text-destructive')}>
      {text}
    </span>
  )
}

function ShiftReportDialog({ shiftId, onClose }: { shiftId: string | null; onClose: () => void }) {
  const x = useReportCtx()
  const report = useShiftReport(shiftId)
  return (
    <Dialog open={Boolean(shiftId)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{x.t('rep.viewer.shiftReport')}</DialogTitle>
          <DialogDescription>{x.t('rep.viewer.shiftReportHint')}</DialogDescription>
        </DialogHeader>
        {report.isPending ? (
          <Skeleton className="h-80 w-full" />
        ) : report.isError ? (
          <ErrorState compact error={report.error} onRetry={() => void report.refetch()} />
        ) : (
          <ShiftReportView report={report.data} />
        )}
      </DialogContent>
    </Dialog>
  )
}
