import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { CalendarClock, ClipboardList, Pencil } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DataTable,
  type FilterDef,
  RowActions,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DEPARTMENTS } from '@/features/employees/schemas/employee.schema'
import {
  BlockSkeleton,
  dubaiTime,
  EmployeeSelect,
  MonthSwitcher,
  thisMonth,
  todayDubai,
  useBranchNames,
  useDuration,
} from '@/features/employees/components/people-shared'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { fetchAllAttendance, useAttendance, useAttendanceCalendar } from '../api/use-attendance'
import {
  ATTENDANCE_SOURCES,
  ATTENDANCE_STATUSES,
  type AttendanceRecord,
  type AttendanceStatus,
} from '../schemas/attendance.schema'
import { AttendanceEditDialog } from './attendance-edit-dialog'

const routeApi = getRouteApi('/_app/attendance')
const DEFAULT_SORT: SortingState = [{ id: 'date', desc: true }]

export const STATUS_VARIANT: Record<
  AttendanceStatus,
  'success' | 'warning' | 'destructive' | 'info'
> = {
  present: 'success',
  late: 'warning',
  absent: 'destructive',
  onLeave: 'info',
}

export function AttendanceStatusBadge({ status }: { status: AttendanceStatus }) {
  const { t } = useTranslation()
  return (
    <Badge variant={STATUS_VARIANT[status]} dot>
      {t(`hr.attendance.status.${status}`)}
    </Badge>
  )
}

export function AttendancePage() {
  const { t } = useTranslation()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const tab = search.tab === 'calendar' ? 'calendar' : 'log'
  return (
    <>
      <PageHeader
        title={t('nav.attendance')}
        description={t('hr.attendance.description')}
        breadcrumbs={[{ label: t('nav.groups.people') }, { label: t('nav.attendance') }]}
      />
      <Tabs
        value={tab}
        onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="log">
            <ClipboardList className="size-4" aria-hidden />
            {t('hr.attendance.tabs.log')}
          </TabsTrigger>
          <TabsTrigger value="calendar">
            <CalendarClock className="size-4" aria-hidden />
            {t('hr.attendance.tabs.calendar')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="log">{tab === 'log' && <AttendanceLog />}</TabsContent>
        <TabsContent value="calendar">
          {tab === 'calendar' && <AttendanceCalendarView />}
        </TabsContent>
      </Tabs>
    </>
  )
}

function AttendanceLog() {
  const { t } = useTranslation()
  const locale = useLocale()
  const duration = useDuration()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const { branches, branchName } = useBranchNames()
  const [editing, setEditing] = useState<AttendanceRecord | null>(null)

  const filters = useMemo<FilterDef[]>(
    () => [
      { id: 'date', label: t('hr.fields.date'), type: 'dateRange' },
      {
        id: 'status',
        label: t('hr.fields.status'),
        type: 'status',
        options: ATTENDANCE_STATUSES.map((s) => ({
          value: s,
          label: t(`hr.attendance.status.${s}`),
          dotClassName: `bg-${STATUS_VARIANT[s] === 'destructive' ? 'destructive' : STATUS_VARIANT[s]}`,
        })),
      },
      {
        id: 'branch',
        label: t('hr.common.branch'),
        type: 'select',
        options: branches.map((b) => ({ value: b.id, label: locale.localized(b) })),
      },
      {
        id: 'department',
        label: t('hr.fields.department'),
        type: 'multiSelect',
        options: DEPARTMENTS.map((d) => ({ value: d, label: t(`hr.departments.${d}`) })),
      },
      {
        id: 'source',
        label: t('hr.attendance.source'),
        type: 'multiSelect',
        options: ATTENDANCE_SOURCES.map((s) => ({
          value: s,
          label: t(`hr.attendance.sources.${s}`),
        })),
      },
    ],
    [t, branches, locale],
  )
  const onSearchChange = useCallback(
    (next: TableSearch) => void navigate({ search: { ...next, tab: 'log' }, replace: true }),
    [navigate],
  )
  const [state, setState] = useTableUrlState({
    search,
    onSearchChange,
    filters,
    defaultSort: DEFAULT_SORT,
  })
  const query = useAttendance(toListQuery(state))
  const rows = query.data?.data ?? []
  const late = rows.filter((r) => r.status === 'late').length
  const absent = rows.filter((r) => r.status === 'absent').length

  const columns = useMemo<ColumnDef<AttendanceRecord>[]>(
    () => [
      {
        id: 'date',
        accessorKey: 'date',
        header: t('hr.fields.date'),
        meta: { label: t('hr.fields.date'), filterId: 'date' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap">{locale.date(row.original.date)}</span>
        ),
      },
      {
        id: 'employeeName',
        accessorKey: 'employeeName',
        header: t('hr.common.employee'),
        enableHiding: false,
        meta: { label: t('hr.common.employee'), headerClassName: 'min-w-44' },
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.employeeName}</div>
            <div className="text-xs text-muted-foreground">
              {t(`hr.departments.${row.original.department}`)} · {branchName(row.original.branchId)}
            </div>
          </div>
        ),
      },
      {
        id: 'scheduled',
        accessorFn: (r) =>
          r.scheduledIn ? `${dubaiTime(r.scheduledIn)}–${dubaiTime(r.scheduledOut)}` : '',
        header: t('hr.attendance.scheduled'),
        enableSorting: false,
        meta: { label: t('hr.attendance.scheduled') },
        cell: ({ getValue }) => (
          <span className="num text-muted-foreground" dir="ltr">
            {String(getValue() || '—')}
          </span>
        ),
      },
      {
        id: 'actualIn',
        accessorFn: (r) => dubaiTime(r.actualIn),
        header: t('hr.attendance.in'),
        meta: { label: t('hr.attendance.in') },
        cell: ({ row }) => <span className="num">{dubaiTime(row.original.actualIn) || '—'}</span>,
      },
      {
        id: 'actualOut',
        accessorFn: (r) => dubaiTime(r.actualOut),
        header: t('hr.attendance.out'),
        enableSorting: false,
        meta: { label: t('hr.attendance.out') },
        cell: ({ row }) => <span className="num">{dubaiTime(row.original.actualOut) || '—'}</span>,
      },
      {
        id: 'lateMinutes',
        accessorKey: 'lateMinutes',
        header: t('hr.attendance.late'),
        meta: { label: t('hr.attendance.late'), align: 'end' },
        cell: ({ row }) =>
          row.original.lateMinutes ? (
            <span className="num text-warning">{duration(row.original.lateMinutes)}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: 'overtimeMinutes',
        accessorKey: 'overtimeMinutes',
        header: t('hr.attendance.overtime'),
        meta: { label: t('hr.attendance.overtime'), align: 'end' },
        cell: ({ row }) =>
          row.original.overtimeMinutes ? (
            <span className="num text-info">{duration(row.original.overtimeMinutes)}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: 'workedMinutes',
        accessorKey: 'workedMinutes',
        header: t('hr.attendance.worked'),
        meta: { label: t('hr.attendance.worked'), align: 'end' },
        cell: ({ row }) => <span className="num">{duration(row.original.workedMinutes)}</span>,
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('hr.fields.status'),
        meta: { label: t('hr.fields.status'), filterId: 'status' },
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <AttendanceStatusBadge status={row.original.status} />
            {row.original.edited && (
              <Badge
                variant="outline"
                title={`${row.original.edited.by}: ${row.original.edited.reason}`}
              >
                {t('hr.attendance.edited')}
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: 'source',
        accessorKey: 'source',
        header: t('hr.attendance.source'),
        meta: { label: t('hr.attendance.source') },
        cell: ({ row }) => t(`hr.attendance.sources.${row.original.source}`),
      },
      {
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => <span className="sr-only">{t('common.actions')}</span>,
        meta: { fixed: true, align: 'end' },
        cell: ({ row }) => (
          <RowActions
            actions={[
              {
                label: t('common.edit'),
                icon: Pencil,
                permission: 'attendance.edit',
                onSelect: () => setEditing(row.original),
              },
            ]}
          />
        ),
      },
    ],
    [t, locale, duration, branchName],
  )

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={t('hr.attendance.records')}
          value={query.data?.meta.total ?? 0}
          loading={query.isPending}
        />
        <StatCard label={t('hr.attendance.lateOnPage')} value={late} loading={query.isPending} />
        <StatCard
          label={t('hr.attendance.absentOnPage')}
          value={absent}
          loading={query.isPending}
        />
      </div>
      <DataTable
        tableId="attendance"
        ariaLabel={t('nav.attendance')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(r) => r.id}
        filters={filters}
        searchPlaceholder={t('hr.attendance.searchPlaceholder')}
        defaultHiddenColumns={['source', 'actualOut']}
        emptyState={{
          icon: ClipboardList,
          title: t('hr.attendance.emptyTitle'),
          description: t('hr.attendance.emptyDescription'),
        }}
        exportOptions={{
          fileName: 'attendance',
          fetchAll: (s) => fetchAllAttendance(toListQuery(s)),
        }}
      />
      <AttendanceEditDialog record={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function AttendanceCalendarView() {
  const { t } = useTranslation()
  const locale = useLocale()
  const duration = useDuration()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const employeeId = typeof search.employee === 'string' ? search.employee : null
  const month = typeof search.month === 'string' ? search.month : thisMonth()
  const calendar = useAttendanceCalendar(employeeId, month)
  const [editing, setEditing] = useState<AttendanceRecord | null>(null)
  const set = (patch: Record<string, string>) =>
    void navigate({ search: (prev) => ({ ...prev, tab: 'calendar', ...patch }), replace: true })

  const records = new Map((calendar.data?.records ?? []).map((r) => [r.date, r]))
  const shifts = new Map((calendar.data?.shifts ?? []).map((s) => [s.date, s]))
  const days = calendar.data?.days ?? []
  const lead = days.length ? (new Date(`${days[0]}T00:00:00Z`).getUTCDay() + 6) % 7 : 0
  const summary = [...records.values()].reduce(
    (s, r) => ({
      present: s.present + (r.status === 'present' || r.status === 'late' ? 1 : 0),
      late: s.late + r.lateMinutes,
      absent: s.absent + (r.status === 'absent' ? 1 : 0),
      overtime: s.overtime + r.overtimeMinutes,
    }),
    { present: 0, late: 0, absent: 0, overtime: 0 },
  )
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    locale.weekday(`2026-01-${String(5 + i).padStart(2, '0')}T12:00:00+04:00`),
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <EmployeeSelect
          value={employeeId}
          onChange={(v) => set({ employee: v })}
          className="w-72"
        />
        <MonthSwitcher value={month} onChange={(m) => set({ month: m })} max={thisMonth()} />
      </div>
      {!employeeId ? (
        <EmptyState icon={CalendarClock} title={t('hr.attendance.pickEmployee')} />
      ) : calendar.isError ? (
        <ErrorState error={calendar.error} onRetry={() => void calendar.refetch()} />
      ) : !calendar.data ? (
        <BlockSkeleton rows={6} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <StatCard label={t('hr.attendance.presentDays')} value={summary.present} />
            <StatCard label={t('hr.attendance.absentDays')} value={summary.absent} />
            <StatCard label={t('hr.attendance.lateMinutes')} value={duration(summary.late)} />
            <StatCard label={t('hr.attendance.overtime')} value={duration(summary.overtime)} />
          </div>
          <Card>
            <CardContent className="p-3">
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
                {weekdays.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: lead }, (_, i) => (
                  <div key={`lead-${i}`} />
                ))}
                {days.map((d) => {
                  const r = records.get(d)
                  const s = shifts.get(d)
                  const future = d > todayDubai()
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={!r}
                      onClick={() => r && setEditing(r)}
                      className={cn(
                        'flex min-h-20 flex-col items-start gap-1 rounded-md border p-1.5 text-start text-xs transition-colors',
                        r ? 'hover:bg-accent' : 'cursor-default',
                        r?.status === 'absent' && 'border-destructive/30 bg-destructive/5',
                        r?.status === 'late' && 'border-warning/30 bg-warning/5',
                        r?.status === 'onLeave' && 'border-info/30 bg-info/5',
                        future && 'opacity-60',
                      )}
                    >
                      <span
                        className={cn('num font-semibold', d === todayDubai() && 'text-primary')}
                      >
                        {Number(d.slice(8))}
                      </span>
                      {r ? (
                        <>
                          <span className={cn('font-medium', `text-${STATUS_VARIANT[r.status]}`)}>
                            {t(`hr.attendance.status.${r.status}`)}
                          </span>
                          {r.actualIn && (
                            <span className="num text-muted-foreground" dir="ltr">
                              {dubaiTime(r.actualIn)}–{dubaiTime(r.actualOut) || '…'}
                            </span>
                          )}
                        </>
                      ) : s ? (
                        <span className="num text-muted-foreground" dir="ltr">
                          {s.segments.map((x) => `${x.start}–${x.end}`).join(' ')}
                        </span>
                      ) : (
                        <span className="text-muted-foreground/60">{t('hr.schedule.off')}</span>
                      )}
                    </button>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </>
      )}
      <AttendanceEditDialog record={editing} onClose={() => setEditing(null)} />
    </div>
  )
}
