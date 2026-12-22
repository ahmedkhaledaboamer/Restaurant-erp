import { zodResolver } from '@hookform/resolvers/zod'
import { useAppSelector } from '@/app/hooks'
import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { Ban, CalendarRange, Check, ListChecks, Plane, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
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
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Form, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useEmployeeOptions } from '@/features/employees/api/use-employees'
import { SelectField, TextAreaField, TextField } from '@/features/employees/components/form-fields'
import {
  BlockSkeleton,
  BranchSelect,
  EmployeeSelect,
  MonthSwitcher,
  thisMonth,
  todayDubai,
  useBranchNames,
} from '@/features/employees/components/people-shared'
import { daysBetween, monthDays } from '@/features/scheduling/lib/dates'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { isApiError } from '@/services/api'
import {
  fetchAllLeaves,
  useCancelLeave,
  useDecideLeave,
  useLeaveBalances,
  useLeaveCalendar,
  useLeaves,
  useRequestLeave,
} from '../api/use-leaves'
import {
  LEAVE_STATUSES,
  LEAVE_TYPES,
  type LeaveFormValues,
  leaveFormSchema,
  type LeavePayload,
  type LeaveRequest,
  type LeaveStatus,
} from '../schemas/leave.schema'

const routeApi = getRouteApi('/_app/leaves')
const DEFAULT_SORT: SortingState = [{ id: 'createdAt', desc: true }]
const STATUS_VARIANT: Record<LeaveStatus, 'warning' | 'success' | 'destructive' | 'muted'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'destructive',
  cancelled: 'muted',
}
const TYPE_COLOR: Record<string, string> = {
  annual: 'bg-primary/80',
  sick: 'bg-destructive/70',
  unpaid: 'bg-muted-foreground/60',
  emergency: 'bg-warning/80',
}

export function LeavesPage() {
  const { t } = useTranslation()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const [requestOpen, setRequestOpen] = useState(false)
  const tab = search.tab === 'calendar' ? 'calendar' : 'requests'
  return (
    <>
      <PageHeader
        title={t('nav.leaves')}
        description={t('hr.leaves.description')}
        breadcrumbs={[{ label: t('nav.groups.people') }, { label: t('nav.leaves') }]}
        actions={
          <Button onClick={() => setRequestOpen(true)}>
            <Plus />
            {t('hr.leaves.new')}
          </Button>
        }
      />
      <Tabs
        value={tab}
        onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="requests">
            <ListChecks className="size-4" aria-hidden />
            {t('hr.leaves.tabs.requests')}
          </TabsTrigger>
          <TabsTrigger value="calendar">
            <CalendarRange className="size-4" aria-hidden />
            {t('hr.leaves.tabs.calendar')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="requests">{tab === 'requests' && <LeaveRequests />}</TabsContent>
        <TabsContent value="calendar">{tab === 'calendar' && <TeamCalendar />}</TabsContent>
      </Tabs>
      <LeaveRequestDialog open={requestOpen} onOpenChange={setRequestOpen} />
    </>
  )
}

function LeaveRequests() {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const { branches, branchName } = useBranchNames()
  const decide = useDecideLeave()
  const cancel = useCancelLeave()
  const [deciding, setDeciding] = useState<{
    leave: LeaveRequest
    decision: 'approved' | 'rejected'
  } | null>(null)

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'status',
        label: t('hr.fields.status'),
        type: 'status',
        options: LEAVE_STATUSES.map((s) => ({
          value: s,
          label: t(`hr.leaves.status.${s}`),
          dotClassName: `bg-${STATUS_VARIANT[s] === 'muted' ? 'muted-foreground' : STATUS_VARIANT[s]}`,
        })),
      },
      {
        id: 'type',
        label: t('hr.leaves.type'),
        type: 'multiSelect',
        options: LEAVE_TYPES.map((x) => ({ value: x, label: t(`hr.leaves.types.${x}`) })),
      },
      {
        id: 'branch',
        label: t('hr.common.branch'),
        type: 'select',
        options: branches.map((b) => ({ value: b.id, label: locale.localized(b) })),
      },
      { id: 'from', label: t('hr.leaves.from'), type: 'dateRange' },
    ],
    [t, branches, locale],
  )
  const onSearchChange = useCallback(
    (next: TableSearch) => void navigate({ search: { ...next, tab: 'requests' }, replace: true }),
    [navigate],
  )
  const [state, setState] = useTableUrlState({
    search,
    onSearchChange,
    filters,
    defaultSort: DEFAULT_SORT,
  })
  const query = useLeaves(toListQuery(state))
  const today = todayDubai()

  const columns = useMemo<ColumnDef<LeaveRequest>[]>(
    () => [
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
        id: 'type',
        accessorKey: 'type',
        header: t('hr.leaves.type'),
        meta: {
          label: t('hr.leaves.type'),
          filterId: 'type',
          exportValue: (l) => t(`hr.leaves.types.${l.type}`),
        },
        cell: ({ row }) => (
          <span className="flex items-center gap-2">
            <span
              className={cn('size-2 rounded-full', TYPE_COLOR[row.original.type])}
              aria-hidden
            />
            {t(`hr.leaves.types.${row.original.type}`)}
          </span>
        ),
      },
      {
        id: 'from',
        accessorKey: 'from',
        header: t('hr.leaves.dates'),
        meta: {
          label: t('hr.leaves.dates'),
          filterId: 'from',
          exportValue: (l) => `${l.from} → ${l.to}`,
        },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap">
            {locale.date(row.original.from)} → {locale.date(row.original.to)}
          </span>
        ),
      },
      {
        id: 'days',
        accessorKey: 'days',
        header: t('hr.common.days'),
        meta: { label: t('hr.common.days'), align: 'end' },
        cell: ({ row }) => <span className="num">{row.original.days}</span>,
      },
      {
        id: 'note',
        accessorKey: 'note',
        header: t('hr.leaves.note'),
        enableSorting: false,
        meta: {
          label: t('hr.leaves.note'),
          cellClassName: 'max-w-64 truncate text-muted-foreground',
        },
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('hr.fields.status'),
        meta: { label: t('hr.fields.status'), filterId: 'status' },
        cell: ({ row }) => (
          <div>
            <Badge variant={STATUS_VARIANT[row.original.status]} dot>
              {t(`hr.leaves.status.${row.original.status}`)}
            </Badge>
            {row.original.decidedBy && (
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                {row.original.decidedBy.name}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('hr.leaves.requestedAt'),
        meta: { label: t('hr.leaves.requestedAt') },
        cell: ({ row }) => (
          <span className="num text-muted-foreground">{locale.date(row.original.createdAt)}</span>
        ),
      },
      {
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => <span className="sr-only">{t('common.actions')}</span>,
        meta: { fixed: true, align: 'end' },
        cell: ({ row }) => {
          const l = row.original
          return (
            <div className="flex items-center justify-end gap-1">
              {l.status === 'pending' && (
                <Can permission="attendance.approve">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="text-success hover:bg-success/10 hover:text-success"
                    aria-label={t('hr.leaves.approve')}
                    onClick={(e) => {
                      e.stopPropagation()
                      setDeciding({ leave: l, decision: 'approved' })
                    }}
                  >
                    <Check />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    aria-label={t('hr.leaves.reject')}
                    onClick={(e) => {
                      e.stopPropagation()
                      setDeciding({ leave: l, decision: 'rejected' })
                    }}
                  >
                    <X />
                  </Button>
                </Can>
              )}
              <RowActions
                actions={[
                  {
                    label: t('hr.leaves.cancel'),
                    icon: Ban,
                    destructive: true,
                    hidden: !['pending', 'approved'].includes(l.status) || l.to < today,
                    onSelect: async () => {
                      const ok = await confirm({
                        title: t('hr.leaves.cancelTitle'),
                        confirmLabel: t('hr.leaves.cancel'),
                        destructive: true,
                      })
                      if (ok) cancel.mutate(l.id)
                    },
                  },
                ]}
              />
            </div>
          )
        },
      },
    ],
    [t, locale, branchName, confirm, cancel, today],
  )

  return (
    <>
      <DataTable
        tableId="leaves"
        ariaLabel={t('nav.leaves')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(l) => l.id}
        filters={filters}
        searchPlaceholder={t('hr.leaves.searchPlaceholder')}
        defaultHiddenColumns={['createdAt']}
        emptyState={{
          icon: Plane,
          title: t('hr.leaves.emptyTitle'),
          description: t('hr.leaves.emptyDescription'),
        }}
        exportOptions={{
          fileName: 'leave-requests',
          fetchAll: (s) => fetchAllLeaves(toListQuery(s)),
        }}
      />
      <DecisionDialog
        value={deciding}
        loading={decide.isPending}
        onClose={() => setDeciding(null)}
        onConfirm={(comment) =>
          deciding &&
          decide.mutate(
            { id: deciding.leave.id, decision: deciding.decision, comment },
            { onSuccess: () => setDeciding(null) },
          )
        }
      />
    </>
  )
}

function DecisionDialog({
  value,
  loading,
  onClose,
  onConfirm,
}: {
  value: { leave: LeaveRequest; decision: 'approved' | 'rejected' } | null
  loading: boolean
  onClose: () => void
  onConfirm: (comment: string) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [comment, setComment] = useState('')
  const balances = useLeaveBalances(value?.leave.employeeId ?? null)
  useEffect(() => setComment(''), [value])
  const balance = balances.data?.find((b) => b.type === value?.leave.type)
  return (
    <Dialog open={value !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {value?.decision === 'approved'
              ? t('hr.leaves.approveTitle')
              : t('hr.leaves.rejectTitle')}
          </DialogTitle>
          <DialogDescription>
            {value &&
              `${value.leave.employeeName} · ${t(`hr.leaves.types.${value.leave.type}`)} · ${locale.date(value.leave.from)} → ${locale.date(value.leave.to)} (${t('hr.common.daysCount', { count: value.leave.days })})`}
          </DialogDescription>
        </DialogHeader>
        {balance && (
          <p className="rounded-md bg-muted p-2 text-sm">
            {t('hr.leaves.balanceLine', {
              remaining: balance.remaining ?? '∞',
              used: balance.used,
              pending: balance.pending,
            })}
          </p>
        )}
        {value?.leave.note && <p className="text-sm text-muted-foreground">“{value.leave.note}”</p>}
        <Textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('hr.leaves.commentPlaceholder')}
          aria-label={t('hr.leaves.comment')}
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={value?.decision === 'rejected' ? 'destructive' : 'default'}
            loading={loading}
            onClick={() => onConfirm(comment)}
          >
            {value?.decision === 'approved' ? t('hr.leaves.approve') : t('hr.leaves.reject')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function TeamCalendar() {
  const { t } = useTranslation()
  const locale = useLocale()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const month = typeof search.month === 'string' ? search.month : thisMonth()
  const branchId = typeof search.branch === 'string' ? search.branch : null
  const days = monthDays(month)
  const calendar = useLeaveCalendar(days[0]!, days[days.length - 1]!, branchId)
  const set = (patch: Record<string, string | undefined>) =>
    void navigate({ search: (prev) => ({ ...prev, tab: 'calendar', ...patch }), replace: true })
  const people = useMemo(() => {
    const map = new Map<string, { name: string; leaves: LeaveRequest[] }>()
    for (const l of calendar.data ?? []) {
      const entry = map.get(l.employeeId) ?? { name: l.employeeName, leaves: [] }
      entry.leaves.push(l)
      map.set(l.employeeId, entry)
    }
    return [...map.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name))
  }, [calendar.data])
  const today = todayDubai()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <MonthSwitcher value={month} onChange={(m) => set({ month: m })} />
        <BranchSelect value={branchId} onChange={(b) => set({ branch: b ?? undefined })} />
        <div className="ms-auto flex flex-wrap gap-3 text-xs text-muted-foreground">
          {LEAVE_TYPES.map((x) => (
            <span key={x} className="flex items-center gap-1.5">
              <span className={cn('size-2.5 rounded-sm', TYPE_COLOR[x])} aria-hidden />
              {t(`hr.leaves.types.${x}`)}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-sm border border-dashed border-foreground/50"
              aria-hidden
            />
            {t('hr.leaves.status.pending')}
          </span>
        </div>
      </div>
      {calendar.isError ? (
        <ErrorState error={calendar.error} onRetry={() => void calendar.refetch()} />
      ) : !calendar.data ? (
        <BlockSkeleton rows={6} />
      ) : people.length === 0 ? (
        <EmptyState icon={CalendarRange} title={t('hr.leaves.calendarEmpty')} />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-muted/50">
                  <th className="sticky start-0 min-w-44 bg-muted/50 p-2 text-start">
                    {t('hr.common.employee')}
                  </th>
                  {days.map((d) => (
                    <th
                      key={d}
                      className={cn(
                        'num w-7 min-w-7 border-s p-1 text-center font-normal',
                        d === today && 'font-semibold text-primary',
                      )}
                    >
                      {Number(d.slice(8))}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {people.map(([id, p]) => (
                  <tr key={id} className="border-t">
                    <td className="sticky start-0 bg-card p-2 font-medium">{p.name}</td>
                    {days.map((d) => {
                      const l = p.leaves.find((x) => x.from <= d && x.to >= d)
                      return (
                        <td key={d} className="border-s p-0.5">
                          {l && (
                            <div
                              title={`${t(`hr.leaves.types.${l.type}`)} · ${t(`hr.leaves.status.${l.status}`)} · ${locale.date(l.from)} → ${locale.date(l.to)}`}
                              className={cn(
                                'h-5 rounded-sm',
                                l.status === 'pending'
                                  ? 'border border-dashed border-foreground/50 bg-transparent'
                                  : TYPE_COLOR[l.type],
                              )}
                            />
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export function LeaveRequestDialog({
  open,
  onOpenChange,
  employeeId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  employeeId?: string
}) {
  const { t } = useTranslation()
  const can = usePermissions()
  const user = useAppSelector((s) => s.auth.user)
  const options = useEmployeeOptions(open)
  const request = useRequestLeave()
  const own = options.data?.find((e) => e.userId === user?.id)
  const forOthers = can('attendance.create')
  const form = useForm<LeaveFormValues, unknown, LeavePayload>({
    resolver: zodResolver(leaveFormSchema),
    defaultValues: {
      employeeId: '',
      type: 'annual',
      from: '',
      to: '',
      note: '',
      attachmentName: null,
    },
  })
  useEffect(() => {
    if (open)
      form.reset({
        employeeId: employeeId ?? own?.id ?? '',
        type: 'annual',
        from: '',
        to: '',
        note: '',
        attachmentName: null,
      })
  }, [open, employeeId, own?.id, form])
  const selected = form.watch('employeeId')
  const from = form.watch('from')
  const to = form.watch('to')
  const type = form.watch('type')
  const balances = useLeaveBalances(selected || null)
  const balance = balances.data?.find((b) => b.type === type)
  const days = from && to && to >= from ? daysBetween(from, to).length : 0

  const onSubmit = form.handleSubmit(async (payload) => {
    try {
      await request.mutateAsync(payload)
      onOpenChange(false)
    } catch (error) {
      if (isApiError(error) && error.fieldErrors)
        for (const [field, message] of Object.entries(error.fieldErrors))
          form.setError(field as keyof LeaveFormValues, { message })
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('hr.leaves.new')}</DialogTitle>
          <DialogDescription>{t('hr.leaves.requestDescription')}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-4">
            <FormField
              control={form.control}
              name="employeeId"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel required>{t('hr.common.employee')}</FormLabel>
                  {forOthers ? (
                    <EmployeeSelect
                      value={field.value || null}
                      onChange={field.onChange}
                      invalid={fieldState.invalid}
                    />
                  ) : (
                    <p className="text-sm font-medium">{own?.name ?? t('hr.checkIn.noEmployee')}</p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
            <SelectField
              control={form.control}
              name="type"
              label={t('hr.leaves.type')}
              options={LEAVE_TYPES.map((x) => ({ value: x, label: t(`hr.leaves.types.${x}`) }))}
            />
            <div className="grid grid-cols-2 gap-4">
              <TextField
                control={form.control}
                name="from"
                label={t('hr.leaves.from')}
                type="date"
                required
              />
              <TextField
                control={form.control}
                name="to"
                label={t('hr.leaves.to')}
                type="date"
                required
              />
            </div>
            {(days > 0 || balance) && (
              <p className="rounded-md bg-muted p-2 text-sm">
                {days > 0 && t('hr.common.daysCount', { count: days })}
                {days > 0 && balance && ' · '}
                {balance && t('hr.leaves.remainingLine', { remaining: balance.remaining ?? '∞' })}
              </p>
            )}
            <TextAreaField
              control={form.control}
              name="note"
              label={t('hr.leaves.note')}
              rows={2}
            />
            {type === 'sick' && (
              <p className="text-xs text-muted-foreground">{t('hr.leaves.sickHint')}</p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={request.isPending} disabled={!forOthers && !own}>
                {t('hr.leaves.submit')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
