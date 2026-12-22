import { zodResolver } from '@hookform/resolvers/zod'
import { useAppSelector } from '@/app/hooks'
import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import {
  Armchair,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  GanttChart,
  ListOrdered,
  Pencil,
  Trash2,
  UserPlus,
  UserX,
  UsersRound,
  X,
} from 'lucide-react'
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
import { StatCard } from '@/components/shared/stat-card'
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
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TextAreaField, TextField } from '@/features/employees/components/form-fields'
import {
  BlockSkeleton,
  BranchSelect,
  useBranchNames,
} from '@/features/employees/components/people-shared'
import { addDays, dayKey } from '@/features/scheduling/lib/dates'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { useLocale } from '@/hooks/use-locale'
import {
  fetchAllReservations,
  useAddToWaitlist,
  useDeleteReservation,
  useReservations,
  useReservationStatus,
  useReservationTimeline,
  useWaitlist,
  useWaitlistStatus,
} from '../api/use-reservations'
import {
  OCCASIONS,
  RESERVATION_SOURCES,
  RESERVATION_STATUSES,
  type Reservation,
  type ReservationStatus,
  type WaitlistFormValues,
  type WaitlistPayload,
  waitlistFormSchema,
} from '../schemas/reservation.schema'
import {
  MessageMenu,
  type ReservationDraft,
  ReservationFormDrawer,
} from './reservation-form-drawer'
import { ReservationTimeline } from './reservation-timeline'

const routeApi = getRouteApi('/_app/reservations')
const TABS = ['timeline', 'list', 'waitlist'] as const
type Tab = (typeof TABS)[number]
const DEFAULT_SORT: SortingState = [{ id: 'date', desc: false }]

export const RESERVATION_VARIANT: Record<
  ReservationStatus,
  'warning' | 'info' | 'brand' | 'success' | 'destructive' | 'muted'
> = {
  pending: 'warning',
  confirmed: 'info',
  seated: 'brand',
  completed: 'success',
  noShow: 'destructive',
  cancelled: 'muted',
}

export function ReservationStatusBadge({ status }: { status: ReservationStatus }) {
  const { t } = useTranslation()
  return (
    <Badge variant={RESERVATION_VARIANT[status]} dot>
      {t(`crm.reservations.status.${status}`)}
    </Badge>
  )
}

/** Status actions offered from a reservation's current status. */
function useStatusActions() {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const status = useReservationStatus()
  return (r: Reservation) => {
    const set = (s: ReservationStatus) => status.mutate({ id: r.id, status: s })
    const items: {
      label: string
      icon: typeof CircleCheck
      onSelect: () => void
      destructive?: boolean
    }[] = []
    if (r.status === 'pending')
      items.push({
        label: t('crm.reservations.actions.confirm'),
        icon: CalendarCheck,
        onSelect: () => set('confirmed'),
      })
    if (r.status === 'pending' || r.status === 'confirmed') {
      items.push({
        label: t('crm.reservations.actions.seat'),
        icon: Armchair,
        onSelect: () => set('seated'),
      })
      items.push({
        label: t('crm.reservations.actions.noShow'),
        icon: UserX,
        onSelect: () => set('noShow'),
      })
      items.push({
        label: t('crm.reservations.actions.cancel'),
        icon: X,
        destructive: true,
        onSelect: async () => {
          const ok = await confirm({
            title: t('crm.reservations.cancelTitle', { code: r.code }),
            confirmLabel: t('crm.reservations.actions.cancel'),
            destructive: true,
          })
          if (ok) set('cancelled')
        },
      })
    }
    if (r.status === 'seated')
      items.push({
        label: t('crm.reservations.actions.complete'),
        icon: CircleCheck,
        onSelect: () => set('completed'),
      })
    return items
  }
}

export function ReservationsPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const activeBranchId = useAppSelector((s) => s.ui.activeBranchId)
  const branchOptions = useBranchOptions()
  const tab: Tab = (TABS as readonly string[]).includes(String(search.tab))
    ? (search.tab as Tab)
    : 'timeline'
  const today = dayKey()
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(search.day ?? '')) ? String(search.day) : today
  const fallbackBranch =
    activeBranchId ??
    branchOptions.data?.find((b) => b.status === 'active' && 'isMain' in b && b.isMain)?.id ??
    branchOptions.data?.find((b) => b.status === 'active')?.id ??
    null
  const branchId = search.branch ? String(search.branch) : fallbackBranch
  const [showCancelled, setShowCancelled] = useState(false)
  const [drawer, setDrawer] = useState<{
    open: boolean
    reservation: Reservation | null
    draft: ReservationDraft
  }>({
    open: false,
    reservation: null,
    draft: { branchId: '', date: today },
  })
  const [waitlistOpen, setWaitlistOpen] = useState(false)

  const setSearch = (patch: Record<string, string | undefined>) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true })
  const openNew = (draft: Partial<ReservationDraft> = {}) =>
    setDrawer({
      open: true,
      reservation: null,
      draft: { branchId: branchId ?? '', date: tab === 'timeline' ? day : today, ...draft },
    })
  const openEdit = (r: Reservation) =>
    setDrawer({ open: true, reservation: r, draft: { branchId: r.branchId, date: r.date } })
  useCreateIntent(() => openNew(), Boolean(branchId))

  return (
    <>
      <PageHeader
        title={t('nav.reservations')}
        description={t('crm.reservations.description')}
        breadcrumbs={[{ label: t('nav.groups.customers') }, { label: t('nav.reservations') }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <BranchSelect
              value={branchId}
              allowAll={false}
              onChange={(v) => setSearch({ branch: v ?? undefined })}
            />
            <Can permission="reservations.create">
              <Button variant="outline" onClick={() => setWaitlistOpen(true)}>
                <UserPlus />
                {t('crm.waitlist.add')}
              </Button>
              <Button onClick={() => openNew()}>
                <CalendarPlus />
                {t('crm.reservations.new')}
              </Button>
            </Can>
          </div>
        }
      />
      <Tabs
        value={tab}
        onValueChange={(v) =>
          void navigate({ search: { tab: v, branch: search.branch }, replace: true })
        }
      >
        <TabsList className="mb-4">
          <TabsTrigger value="timeline">
            <GanttChart className="size-4" aria-hidden />
            {t('crm.reservations.tabs.timeline')}
          </TabsTrigger>
          <TabsTrigger value="list">
            <ListOrdered className="size-4" aria-hidden />
            {t('crm.reservations.tabs.list')}
          </TabsTrigger>
          <TabsTrigger value="waitlist">
            <Clock className="size-4" aria-hidden />
            {t('crm.reservations.tabs.waitlist')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="timeline">
          {tab === 'timeline' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t('crm.reservations.previousDay')}
                  onClick={() => setSearch({ day: addDays(day, -1) })}
                >
                  <ChevronLeft className="rtl:-scale-x-100" />
                </Button>
                <Input
                  type="date"
                  value={day}
                  onChange={(e) => e.target.value && setSearch({ day: e.target.value })}
                  aria-label={t('crm.reservations.date')}
                  className="w-40"
                />
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t('crm.reservations.nextDay')}
                  onClick={() => setSearch({ day: addDays(day, 1) })}
                >
                  <ChevronRight className="rtl:-scale-x-100" />
                </Button>
                {day !== today && (
                  <Button variant="ghost" onClick={() => setSearch({ day: undefined })}>
                    {t('crm.reservations.today')}
                  </Button>
                )}
                <span className="text-sm font-medium">{locale.date(`${day}T12:00:00Z`)}</span>
                <label className="ms-auto flex items-center gap-2 text-sm">
                  <Switch checked={showCancelled} onCheckedChange={setShowCancelled} />
                  {t('crm.reservations.showCancelled')}
                </label>
              </div>
              <DayStats date={day} branchId={branchId} />
              <ReservationTimeline
                date={day}
                branchId={branchId}
                showCancelled={showCancelled}
                onOpen={openEdit}
                onCreate={(draft) => openNew({ ...draft, date: day })}
              />
              <p className="text-xs text-muted-foreground">{t('crm.reservations.timelineHint')}</p>
            </div>
          )}
        </TabsContent>
        <TabsContent value="list">
          {tab === 'list' && <ReservationList onEdit={openEdit} />}
        </TabsContent>
        <TabsContent value="waitlist">
          {tab === 'waitlist' && (
            <Waitlist branchId={branchId} onAdd={() => setWaitlistOpen(true)} onSeat={openNew} />
          )}
        </TabsContent>
      </Tabs>
      <ReservationFormDrawer
        open={drawer.open}
        onOpenChange={(open) => setDrawer((d) => ({ ...d, open }))}
        reservation={drawer.reservation}
        draft={drawer.draft}
      />
      <WaitlistDialog open={waitlistOpen} onOpenChange={setWaitlistOpen} branchId={branchId} />
    </>
  )
}

function DayStats({ date, branchId }: { date: string; branchId: string | null }) {
  const { t } = useTranslation()
  const timeline = useReservationTimeline(date, branchId)
  const list = (timeline.data?.reservations ?? []).filter((r) => r.status !== 'cancelled')
  const covers = list.reduce((s, r) => s + r.partySize, 0)
  const loading = timeline.isPending
  return (
    <div className="grid gap-4 sm:grid-cols-4">
      <StatCard
        loading={loading}
        label={t('crm.reservations.stats.bookings')}
        value={list.length}
        icon={CalendarClock}
      />
      <StatCard
        loading={loading}
        label={t('crm.reservations.stats.covers')}
        value={covers}
        icon={UsersRound}
      />
      <StatCard
        loading={loading}
        label={t('crm.reservations.stats.seated')}
        value={list.filter((r) => r.status === 'seated').length}
        icon={Armchair}
      />
      <StatCard
        loading={loading}
        label={t('crm.reservations.stats.pending')}
        value={list.filter((r) => r.status === 'pending').length}
        icon={Clock}
      />
    </div>
  )
}

function ReservationList({ onEdit }: { onEdit: (r: Reservation) => void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const { branches, branchName } = useBranchNames()
  const remove = useDeleteReservation()
  const statusActions = useStatusActions()
  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'status',
        label: t('crm.fields.status'),
        type: 'multiSelect',
        options: RESERVATION_STATUSES.map((s) => ({
          value: s,
          label: t(`crm.reservations.status.${s}`),
        })),
      },
      { id: 'date', label: t('crm.reservations.date'), type: 'dateRange' },
      {
        id: 'branch',
        label: t('hr.common.branch'),
        type: 'select',
        options: branches.map((b) => ({ value: b.id, label: locale.localized(b) })),
      },
      {
        id: 'source',
        label: t('crm.reservations.source'),
        type: 'multiSelect',
        options: RESERVATION_SOURCES.map((s) => ({
          value: s,
          label: t(`crm.reservations.sources.${s}`),
        })),
      },
      {
        id: 'occasion',
        label: t('crm.reservations.occasion'),
        type: 'multiSelect',
        options: OCCASIONS.map((s) => ({ value: s, label: t(`crm.reservations.occasions.${s}`) })),
      },
      { id: 'partySize', label: t('crm.reservations.partySize'), type: 'numberRange' },
    ],
    [t, branches, locale],
  )
  const onSearchChange = useCallback(
    (next: TableSearch) => void navigate({ search: { ...next, tab: 'list' }, replace: true }),
    [navigate],
  )
  const [state, setState] = useTableUrlState({
    search,
    onSearchChange,
    filters,
    defaultSort: DEFAULT_SORT,
  })
  const query = useReservations(toListQuery(state))

  const columns = useMemo<ColumnDef<Reservation>[]>(
    () => [
      {
        id: 'date',
        accessorFn: (r) => `${r.date} ${r.time}`,
        header: t('crm.reservations.when'),
        meta: { label: t('crm.reservations.when'), filterId: 'date' },
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <div className="num font-medium">{row.original.time}</div>
            <div className="text-xs text-muted-foreground">
              {locale.date(`${row.original.date}T12:00:00Z`)}
            </div>
          </div>
        ),
      },
      {
        id: 'name',
        accessorKey: 'name',
        header: t('crm.reservations.guest'),
        enableHiding: false,
        meta: { label: t('crm.reservations.guest'), headerClassName: 'min-w-44' },
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.name}</div>
            <div className="ltr-content num text-xs text-muted-foreground">
              {row.original.code} · {locale.phone(row.original.phone)}
            </div>
          </div>
        ),
      },
      {
        id: 'partySize',
        accessorKey: 'partySize',
        header: t('crm.reservations.partySize'),
        meta: { label: t('crm.reservations.partySize'), align: 'end', filterId: 'partySize' },
        cell: ({ row }) => <span className="num">{row.original.partySize}</span>,
      },
      {
        id: 'tables',
        accessorFn: (r) => r.tableNumbers.join(', '),
        header: t('crm.reservations.tables'),
        enableSorting: false,
        meta: { label: t('crm.reservations.tables') },
        cell: ({ row }) =>
          row.original.tableNumbers.length ? (
            <span className="num">{row.original.tableNumbers.map((n) => `T${n}`).join(', ')}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: 'branch',
        accessorFn: (r) => branchName(r.branchId),
        header: t('hr.common.branch'),
        enableSorting: false,
        meta: { label: t('hr.common.branch'), filterId: 'branch' },
      },
      {
        id: 'occasion',
        accessorKey: 'occasion',
        header: t('crm.reservations.occasion'),
        enableSorting: false,
        meta: {
          label: t('crm.reservations.occasion'),
          filterId: 'occasion',
          exportValue: (r) => t(`crm.reservations.occasions.${r.occasion}`),
        },
        cell: ({ row }) =>
          row.original.occasion === 'none' ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            t(`crm.reservations.occasions.${row.original.occasion}`)
          ),
      },
      {
        id: 'source',
        accessorKey: 'source',
        header: t('crm.reservations.source'),
        enableSorting: false,
        meta: {
          label: t('crm.reservations.source'),
          filterId: 'source',
          exportValue: (r) => t(`crm.reservations.sources.${r.source}`),
        },
        cell: ({ row }) => t(`crm.reservations.sources.${row.original.source}`),
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('crm.fields.status'),
        meta: {
          label: t('crm.fields.status'),
          filterId: 'status',
          exportValue: (r) => t(`crm.reservations.status.${r.status}`),
        },
        cell: ({ row }) => <ReservationStatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => <span className="sr-only">{t('common.actions')}</span>,
        meta: { fixed: true, align: 'end' },
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <MessageMenu reservation={row.original} size="icon-sm" />
            <RowActions
              label={t('common.actions')}
              actions={[
                {
                  label: t('common.edit'),
                  icon: Pencil,
                  permission: 'reservations.edit',
                  onSelect: () => onEdit(row.original),
                },
                ...statusActions(row.original).map((a) => ({
                  ...a,
                  permission: 'reservations.edit' as const,
                })),
                {
                  label: t('common.delete'),
                  icon: Trash2,
                  permission: 'reservations.delete',
                  destructive: true,
                  separator: true,
                  onSelect: async () => {
                    const ok = await confirm({
                      title: t('crm.reservations.deleteTitle', { code: row.original.code }),
                      confirmLabel: t('common.delete'),
                      destructive: true,
                    })
                    if (ok) remove.mutate(row.original.id)
                  },
                },
              ]}
            />
          </div>
        ),
      },
    ],
    [t, locale, branchName, onEdit, statusActions, confirm, remove],
  )

  return (
    <DataTable
      tableId="reservations"
      ariaLabel={t('nav.reservations')}
      columns={columns}
      query={query}
      state={state}
      onStateChange={setState}
      getRowId={(r) => r.id}
      filters={filters}
      searchPlaceholder={t('crm.reservations.searchPlaceholder')}
      onRowClick={onEdit}
      defaultHiddenColumns={['source', 'branch']}
      exportOptions={{
        fileName: 'reservations',
        fetchAll: (st) => fetchAllReservations(toListQuery(st)),
      }}
      emptyState={{
        icon: CalendarClock,
        title: t('crm.reservations.emptyTitle'),
        description: t('crm.reservations.emptyDescription'),
      }}
    />
  )
}

function Waitlist({
  branchId,
  onAdd,
  onSeat,
}: {
  branchId: string | null
  onAdd: () => void
  onSeat: (draft: Partial<ReservationDraft>) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const list = useWaitlist(branchId)
  const setStatus = useWaitlistStatus()
  const [, tick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 30_000)
    return () => window.clearInterval(id)
  }, [])
  if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />
  if (!list.data) return <BlockSkeleton rows={4} />
  const waiting = list.data.filter((w) => w.status === 'waiting')
  if (!waiting.length)
    return (
      <EmptyState
        icon={Clock}
        title={t('crm.waitlist.emptyTitle')}
        description={t('crm.waitlist.emptyDescription')}
        action={
          <Can permission="reservations.create">
            <Button onClick={onAdd}>
              <UserPlus />
              {t('crm.waitlist.add')}
            </Button>
          </Can>
        }
      />
    )
  return (
    <Card>
      <CardContent className="p-0">
        <ul className="divide-y">
          {waiting.map((w, i) => {
            const waited = Math.max(0, Math.round((Date.now() - Date.parse(w.addedAt)) / 60_000))
            const late = waited > w.quotedMinutes
            return (
              <li key={w.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="num grid size-8 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                  {i + 1}
                </span>
                <div className="min-w-40 flex-1">
                  <div className="font-medium">
                    {w.name} ·{' '}
                    <span className="text-muted-foreground">
                      {t('crm.reservations.guestsShort', { count: w.partySize })}
                    </span>
                  </div>
                  <div className="ltr-content num text-xs text-muted-foreground">
                    {locale.phone(w.phone)}
                  </div>
                  {w.notes && <div className="text-xs text-muted-foreground">{w.notes}</div>}
                </div>
                <Badge variant={late ? 'destructive' : 'secondary'} className="num">
                  {t('crm.waitlist.waited', { waited, quoted: w.quotedMinutes })}
                </Badge>
                <Can permission="reservations.edit">
                  <Button
                    size="sm"
                    onClick={() => {
                      setStatus.mutate({ id: w.id, status: 'seated' })
                      onSeat({ time: undefined })
                    }}
                  >
                    <Armchair />
                    {t('crm.waitlist.seat')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setStatus.mutate({ id: w.id, status: 'left' })}
                  >
                    {t('crm.waitlist.left')}
                  </Button>
                </Can>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}

function WaitlistDialog({
  open,
  onOpenChange,
  branchId,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  branchId: string | null
}) {
  const { t } = useTranslation()
  const add = useAddToWaitlist()
  const form = useForm<WaitlistFormValues, unknown, WaitlistPayload>({
    resolver: zodResolver(waitlistFormSchema),
    defaultValues: { name: '', phone: '', partySize: 2, quotedMinutes: 20, notes: '' },
  })
  useEffect(() => {
    if (open) form.reset({ name: '', phone: '', partySize: 2, quotedMinutes: 20, notes: '' })
  }, [open, form])
  const onSubmit = form.handleSubmit(async (payload) => {
    if (!branchId) return
    await add.mutateAsync({ ...payload, branchId })
    onOpenChange(false)
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('crm.waitlist.add')}</DialogTitle>
          <DialogDescription>{t('crm.waitlist.addDescription')}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={(e) => void onSubmit(e).catch(() => undefined)}
            noValidate
            className="space-y-4"
          >
            <TextField control={form.control} name="name" label={t('crm.fields.name')} required />
            <TextField
              control={form.control}
              name="phone"
              label={t('crm.fields.phone')}
              prefix="+971"
              dir="ltr"
              inputMode="tel"
              required
            />
            <div className="grid grid-cols-2 gap-4">
              <TextField
                control={form.control}
                name="partySize"
                label={t('crm.reservations.partySize')}
                type="number"
                inputMode="numeric"
              />
              <TextField
                control={form.control}
                name="quotedMinutes"
                label={t('crm.waitlist.quoted')}
                type="number"
                inputMode="numeric"
              />
            </div>
            <TextAreaField
              control={form.control}
              name="notes"
              label={t('crm.reservations.notes')}
              rows={2}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={add.isPending} disabled={!branchId}>
                {t('crm.waitlist.add')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
