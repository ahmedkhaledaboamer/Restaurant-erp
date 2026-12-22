import { getRouteApi, useNavigate } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import {
  BookmarkPlus,
  Coins,
  Crown,
  Pencil,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react'
import { useCallback, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import {
  DataTable,
  RowActions,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import {
  fetchAllCustomers,
  useCreateSegment,
  useCrmCustomers,
  useCustomerStats,
  useDeleteCustomer,
  useDeleteSegment,
  useSegments,
} from '../api/use-customers'
import type { CrmCustomer } from '../schemas/crm.schema'
import { CustomerFormDrawer } from './customer-form-drawer'
import {
  filtersToSegment,
  segmentToFilters,
  TagBadges,
  TierBadge,
  useCustomerFilters,
} from './customer-shared'

const routeApi = getRouteApi('/_app/customers/')
const DEFAULT_SORT: SortingState = [{ id: 'lastVisitAt', desc: true }]
const sameParams = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a).sort()
  const kb = Object.keys(b).sort()
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k])
}

export function CustomersPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const can = usePermissions()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const go = useNavigate()
  const filters = useCustomerFilters()
  const stats = useCustomerStats()
  const segments = useSegments()
  const remove = useDeleteCustomer()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<CrmCustomer | null>(null)
  useCreateIntent(() => {
    setEditing(null)
    setFormOpen(true)
  })
  const [saveOpen, setSaveOpen] = useState(false)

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
  const query = useCrmCustomers(toListQuery(state))
  const current = filtersToSegment(state.filters)
  const hasFilters = Object.keys(current).length > 0
  const activeSegment = segments.data?.find((s) => sameParams(s.filters, current))

  const open = useCallback(
    (c: CrmCustomer) => void go({ to: '/customers/$customerId', params: { customerId: c.id } }),
    [go],
  )

  const columns = useMemo<ColumnDef<CrmCustomer>[]>(
    () => [
      {
        id: 'name',
        accessorKey: 'name',
        header: t('crm.fields.name'),
        enableHiding: false,
        meta: { label: t('crm.fields.name'), headerClassName: 'min-w-52' },
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-medium">{row.original.name}</span>
              {row.original.hasAccount && (
                <UserRound
                  className="size-3.5 shrink-0 text-primary"
                  aria-label={t('crm.fields.hasAccount')}
                />
              )}
            </div>
            <div className="ltr-content num text-xs text-muted-foreground">
              {locale.phone(row.original.phone)}
            </div>
          </div>
        ),
      },
      {
        id: 'tier',
        accessorKey: 'tier',
        header: t('crm.fields.tier'),
        enableSorting: false,
        meta: {
          label: t('crm.fields.tier'),
          filterId: 'tier',
          exportValue: (c) => t(`crm.tiers.${c.tier}`),
        },
        cell: ({ row }) => <TierBadge tier={row.original.tier} />,
      },
      {
        id: 'tags',
        accessorFn: (c) => c.tags.join(', '),
        header: t('crm.fields.tags'),
        enableSorting: false,
        meta: {
          label: t('crm.fields.tags'),
          filterId: 'tags',
          exportValue: (c) => c.tags.map((x) => t(`crm.tags.${x}`)).join(', '),
        },
        cell: ({ row }) => <TagBadges tags={row.original.tags} />,
      },
      {
        id: 'visits',
        accessorKey: 'visits',
        header: t('crm.fields.visits'),
        meta: { label: t('crm.fields.visits'), align: 'end', filterId: 'visits' },
        cell: ({ row }) => <span className="num">{locale.number(row.original.visits)}</span>,
      },
      {
        id: 'totalSpent',
        accessorKey: 'totalSpent',
        header: t('crm.fields.totalSpent'),
        meta: { label: t('crm.fields.totalSpent'), align: 'end', filterId: 'spent' },
        cell: ({ row }) => (
          <span className="num font-medium">{locale.currency(row.original.totalSpent)}</span>
        ),
      },
      {
        id: 'averageTicket',
        accessorKey: 'averageTicket',
        header: t('crm.fields.averageTicket'),
        meta: { label: t('crm.fields.averageTicket'), align: 'end' },
        cell: ({ row }) => (
          <span className="num">{locale.currency(row.original.averageTicket)}</span>
        ),
      },
      {
        id: 'lastVisitAt',
        accessorKey: 'lastVisitAt',
        header: t('crm.fields.lastVisit'),
        meta: { label: t('crm.fields.lastVisit'), filterId: 'lastVisit' },
        cell: ({ row }) =>
          row.original.lastVisitAt ? (
            <span className="whitespace-nowrap" title={locale.dateTime(row.original.lastVisitAt)}>
              {locale.relative(row.original.lastVisitAt)}
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: 'points',
        accessorKey: 'points',
        header: t('crm.fields.points'),
        meta: { label: t('crm.fields.points'), align: 'end', filterId: 'points' },
        cell: ({ row }) => <span className="num">{locale.number(row.original.points)}</span>,
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('crm.fields.createdAt'),
        meta: { label: t('crm.fields.createdAt') },
        cell: ({ row }) => <span className="num">{locale.date(row.original.createdAt)}</span>,
      },
      {
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => <span className="sr-only">{t('common.actions')}</span>,
        meta: { fixed: true, align: 'end' },
        cell: ({ row }) => (
          <RowActions
            label={t('common.actions')}
            actions={[
              {
                label: t('crm.common.viewProfile'),
                icon: UserRound,
                onSelect: () => open(row.original),
              },
              {
                label: t('common.edit'),
                icon: Pencil,
                permission: 'customers.edit',
                onSelect: () => {
                  setEditing(row.original)
                  setFormOpen(true)
                },
              },
              {
                label: t('common.delete'),
                icon: Trash2,
                permission: 'customers.delete',
                destructive: true,
                separator: true,
                onSelect: async () => {
                  const ok = await confirm({
                    title: t('crm.customers.deleteTitle', { name: row.original.name }),
                    description: t('crm.customers.deleteDescription'),
                    confirmLabel: t('common.delete'),
                    destructive: true,
                  })
                  if (ok) remove.mutate({ id: row.original.id, name: row.original.name })
                },
              },
            ]}
          />
        ),
      },
    ],
    [t, locale, open, confirm, remove],
  )

  const s = stats.data
  return (
    <>
      <PageHeader
        title={t('nav.customers')}
        description={t('crm.customers.description')}
        breadcrumbs={[{ label: t('nav.groups.customers') }, { label: t('nav.customers') }]}
        actions={
          <Can permission="customers.create">
            <Button
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <UserPlus />
              {t('crm.customers.new')}
            </Button>
          </Can>
        }
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          loading={stats.isPending}
          label={t('crm.stats.total')}
          value={s ? locale.number(s.total) : '—'}
          icon={UsersRound}
          footer={s ? t('crm.stats.newThisMonth', { count: s.newThisMonth }) : undefined}
        />
        <StatCard
          loading={stats.isPending}
          label={t('crm.stats.returning')}
          value={s ? locale.number(s.returning) : '—'}
          icon={Sparkles}
        />
        <StatCard
          loading={stats.isPending}
          label={t('crm.stats.vip')}
          value={s ? locale.number(s.vip) : '—'}
          icon={Crown}
        />
        <StatCard
          loading={stats.isPending}
          label={t('crm.stats.atRisk')}
          value={s ? locale.number(s.atRisk) : '—'}
          icon={ShieldAlert}
        />
        <StatCard
          loading={stats.isPending}
          label={t('crm.stats.pointsLiability')}
          value={s ? locale.currency(s.pointsLiability) : '—'}
          icon={Coins}
          footer={
            s ? t('crm.stats.averageSpend', { amount: locale.currency(s.averageSpend) }) : undefined
          }
        />
      </div>

      <div
        className="mb-3 flex flex-wrap items-center gap-2"
        role="group"
        aria-label={t('crm.segments.title')}
      >
        <span className="text-xs font-medium text-muted-foreground">
          {t('crm.segments.title')}:
        </span>
        {segments.isPending &&
          Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-7 w-28 rounded-full" />
          ))}
        {segments.data?.map((seg) => {
          const active = seg.id === activeSegment?.id
          return (
            <span
              key={seg.id}
              className={cn(
                'inline-flex items-center rounded-full border text-xs transition-colors',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-card hover:bg-accent',
              )}
            >
              <button
                type="button"
                aria-pressed={active}
                className="flex items-center gap-1.5 py-1 pe-2 ps-3"
                onClick={() =>
                  setState({
                    ...state,
                    page: 1,
                    filters: active ? {} : segmentToFilters(seg.filters, filters),
                  })
                }
              >
                {locale.pick(seg.nameEn, seg.nameAr)}
                <span className={cn('num', active ? 'opacity-80' : 'text-muted-foreground')}>
                  {locale.number(seg.count)}
                </span>
              </button>
              {!seg.isSystem && can('customers.edit') && (
                <DeleteSegment id={seg.id} name={locale.pick(seg.nameEn, seg.nameAr)} />
              )}
            </span>
          )
        })}
        {hasFilters && !activeSegment && (
          <Can permission="customers.edit">
            <Button size="sm" variant="ghost" className="h-7" onClick={() => setSaveOpen(true)}>
              <BookmarkPlus />
              {t('crm.segments.save')}
            </Button>
          </Can>
        )}
      </div>

      <DataTable
        tableId="crm-customers"
        ariaLabel={t('nav.customers')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(c) => c.id}
        filters={filters}
        searchPlaceholder={t('crm.customers.searchPlaceholder')}
        onRowClick={open}
        defaultHiddenColumns={['averageTicket', 'createdAt']}
        exportOptions={{
          fileName: 'customers',
          fetchAll: (st) => fetchAllCustomers(toListQuery(st)),
        }}
        emptyState={{
          icon: UsersRound,
          title: t('crm.customers.emptyTitle'),
          description: t('crm.customers.emptyDescription'),
        }}
      />

      <CustomerFormDrawer
        open={formOpen}
        onOpenChange={setFormOpen}
        customer={editing}
        onCreated={(c) => open(c)}
      />
      <SaveSegmentDialog open={saveOpen} onOpenChange={setSaveOpen} filters={current} />
    </>
  )
}

function DeleteSegment({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const remove = useDeleteSegment()
  return (
    <button
      type="button"
      className="me-1 rounded-full p-0.5 hover:bg-destructive/10 hover:text-destructive"
      aria-label={t('crm.segments.delete', { name })}
      onClick={async () => {
        const ok = await confirm({
          title: t('crm.segments.deleteTitle', { name }),
          confirmLabel: t('common.delete'),
          destructive: true,
        })
        if (ok) remove.mutate(id)
      }}
    >
      <X className="size-3" />
    </button>
  )
}

function SaveSegmentDialog({
  open,
  onOpenChange,
  filters,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  filters: Record<string, string>
}) {
  const { t } = useTranslation()
  const create = useCreateSegment()
  const ids = { en: useId(), ar: useId() }
  const [nameEn, setNameEn] = useState('')
  const [nameAr, setNameAr] = useState('')
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (o) {
          setNameEn('')
          setNameAr('')
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('crm.segments.save')}</DialogTitle>
          <DialogDescription>{t('crm.segments.saveDescription')}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (nameEn.trim().length < 2) return
            create.mutate({ nameEn, nameAr, filters }, { onSuccess: () => onOpenChange(false) })
          }}
        >
          <div className="space-y-2">
            <Label htmlFor={ids.en}>
              {t('crm.segments.nameEn')} <span className="text-destructive">*</span>
            </Label>
            <Input
              id={ids.en}
              dir="ltr"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              maxLength={60}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={ids.ar}>{t('crm.segments.nameAr')}</Label>
            <Input
              id={ids.ar}
              dir="rtl"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              maxLength={60}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={create.isPending} disabled={nameEn.trim().length < 2}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
