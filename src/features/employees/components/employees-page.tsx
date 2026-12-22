import { getRouteApi, useNavigate } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { IdCard, Pencil, Trash2, UserPlus, UsersRound } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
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
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { useLocale } from '@/hooks/use-locale'
import {
  fetchAllEmployees,
  useDeleteEmployee,
  useEmployees,
  useExpiringDocuments,
} from '../api/use-employees'
import {
  DEPARTMENTS,
  EMPLOYEE_STATUSES,
  type EmployeeRow,
  NATIONALITIES,
} from '../schemas/employee.schema'
import { EmployeeFormDrawer } from './employee-form-drawer'
import { EmployeeStatusBadge, ExpiryBadge, Initials, useBranchNames } from './people-shared'

const routeApi = getRouteApi('/_app/employees/')
const DEFAULT_SORT: SortingState = [{ id: 'code', desc: false }]

export function EmployeesPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const go = useNavigate()
  const { branches, branchName } = useBranchNames()
  const remove = useDeleteEmployee()
  const expiring = useExpiringDocuments(30)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<EmployeeRow | null>(null)
  useCreateIntent(() => {
    setEditing(null)
    setFormOpen(true)
  })

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'department',
        label: t('hr.fields.department'),
        type: 'multiSelect',
        options: DEPARTMENTS.map((d) => ({ value: d, label: t(`hr.departments.${d}`) })),
      },
      {
        id: 'branch',
        label: t('hr.common.branch'),
        type: 'select',
        options: branches.map((b) => ({ value: b.id, label: locale.localized(b) })),
      },
      {
        id: 'status',
        label: t('hr.fields.status'),
        type: 'status',
        options: EMPLOYEE_STATUSES.map((s) => ({
          value: s,
          label: t(`hr.employees.status.${s}`),
          dotClassName:
            s === 'active'
              ? 'bg-success'
              : s === 'onLeave'
                ? 'bg-info'
                : s === 'suspended'
                  ? 'bg-warning'
                  : 'bg-muted-foreground',
        })),
      },
      {
        id: 'nationality',
        label: t('hr.fields.nationality'),
        type: 'multiSelect',
        options: NATIONALITIES.map((n) => ({ value: n, label: t(`hr.nationalities.${n}`) })),
      },
      { id: 'expiry', label: t('hr.fields.expiryDays'), type: 'numberRange' },
      { id: 'hireDate', label: t('hr.fields.hireDate'), type: 'dateRange' },
    ],
    [t, branches, locale],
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
  const query = useEmployees(toListQuery(state))

  const open = useCallback(
    (e: EmployeeRow, tab?: string) =>
      void go({
        to: '/employees/$employeeId',
        params: { employeeId: e.id },
        search: tab ? { tab } : {},
      }),
    [go],
  )

  const columns = useMemo<ColumnDef<EmployeeRow>[]>(
    () => [
      {
        id: 'name',
        accessorKey: 'name',
        header: t('hr.fields.name'),
        enableHiding: false,
        meta: { label: t('hr.fields.name'), headerClassName: 'min-w-56' },
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-3">
            <Initials name={row.original.name} />
            <div className="min-w-0">
              <div className="truncate font-medium">{row.original.name}</div>
              <div className="num text-xs text-muted-foreground">{row.original.code}</div>
            </div>
          </div>
        ),
      },
      {
        id: 'jobTitle',
        accessorKey: 'jobTitle',
        header: t('hr.fields.jobTitle'),
        meta: {
          label: t('hr.fields.jobTitle'),
          exportValue: (e) => t(`hr.jobTitles.${e.jobTitle}`),
        },
        cell: ({ row }) => (
          <div>
            <div>{t(`hr.jobTitles.${row.original.jobTitle}`)}</div>
            <div className="text-xs text-muted-foreground">
              {t(`hr.departments.${row.original.department}`)}
            </div>
          </div>
        ),
      },
      {
        id: 'department',
        accessorKey: 'department',
        header: t('hr.fields.department'),
        meta: {
          label: t('hr.fields.department'),
          filterId: 'department',
          exportValue: (e) => t(`hr.departments.${e.department}`),
        },
        cell: ({ row }) => t(`hr.departments.${row.original.department}`),
      },
      {
        id: 'branch',
        accessorFn: (e) => branchName(e.branchId),
        header: t('hr.common.branch'),
        enableSorting: false,
        meta: { label: t('hr.common.branch'), filterId: 'branch' },
      },
      {
        id: 'phone',
        accessorKey: 'phone',
        header: t('hr.fields.phone'),
        enableSorting: false,
        meta: { label: t('hr.fields.phone') },
        cell: ({ row }) => (
          <span className="ltr-content num whitespace-nowrap text-muted-foreground">
            {locale.phone(row.original.phone)}
          </span>
        ),
      },
      {
        id: 'nearestExpiryDays',
        accessorKey: 'nearestExpiryDays',
        header: t('hr.fields.documents'),
        meta: {
          label: t('hr.fields.documents'),
          filterId: 'expiry',
          exportValue: (e) => e.nearestExpiryDays,
        },
        cell: ({ row }) => (
          <ExpiryBadge
            days={row.original.nearestExpiryDays}
            type={
              row.original.nearestExpiryDays != null && row.original.nearestExpiryDays <= 30
                ? row.original.nearestExpiryType
                : null
            }
          />
        ),
      },
      {
        id: 'monthlyGross',
        accessorKey: 'monthlyGross',
        header: t('hr.fields.monthlyGross'),
        meta: { label: t('hr.fields.monthlyGross'), align: 'end' },
        cell: ({ row }) => (
          <span className="num">{locale.currency(row.original.monthlyGross)}</span>
        ),
      },
      {
        id: 'hireDate',
        accessorKey: 'hireDate',
        header: t('hr.fields.hireDate'),
        meta: { label: t('hr.fields.hireDate') },
        cell: ({ row }) => <span className="num">{locale.date(row.original.hireDate)}</span>,
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('hr.fields.status'),
        meta: { label: t('hr.fields.status'), filterId: 'status' },
        cell: ({ row }) => <EmployeeStatusBadge status={row.original.status} />,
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
              { label: t('hr.common.view'), icon: UsersRound, onSelect: () => open(row.original) },
              {
                label: t('hr.documents.title'),
                icon: IdCard,
                onSelect: () => open(row.original, 'documents'),
              },
              {
                label: t('common.edit'),
                icon: Pencil,
                permission: 'employees.edit',
                onSelect: () => {
                  setEditing(row.original)
                  setFormOpen(true)
                },
              },
              {
                label: t('common.delete'),
                icon: Trash2,
                permission: 'employees.delete',
                destructive: true,
                separator: true,
                onSelect: async () => {
                  const ok = await confirm({
                    title: t('hr.employees.deleteTitle', { name: row.original.name }),
                    description: t('hr.employees.deleteDescription'),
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
    [t, locale, branchName, open, confirm, remove],
  )

  const alerts = expiring.data ?? []
  const urgent = alerts.filter((a) => a.daysLeft <= 7).length

  return (
    <>
      <PageHeader
        title={t('nav.employees')}
        description={t('hr.employees.description')}
        breadcrumbs={[{ label: t('nav.groups.people') }, { label: t('nav.employees') }]}
        actions={
          <Can permission="employees.create">
            <Button
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <UserPlus />
              {t('hr.employees.new')}
            </Button>
          </Can>
        }
      />

      {alerts.length > 0 && (
        <button
          type="button"
          onClick={() =>
            setState({ ...state, page: 1, filters: { ...state.filters, expiry: { max: 30 } } })
          }
          className="mb-4 flex w-full items-center gap-3 rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-start text-sm transition-colors hover:bg-warning/15"
        >
          <IdCard className="size-5 shrink-0 text-warning" aria-hidden />
          <span className="flex-1">
            <span className="font-medium">
              {t('hr.documents.alertTitle', { count: alerts.length })}
            </span>{' '}
            <span className="text-muted-foreground">
              {t('hr.documents.alertDescription', { count: urgent })}
            </span>
          </span>
          <span className="font-medium text-primary">{t('hr.documents.showExpiring')}</span>
        </button>
      )}

      <DataTable
        tableId="employees"
        ariaLabel={t('nav.employees')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(e) => e.id}
        filters={filters}
        searchPlaceholder={t('hr.employees.searchPlaceholder')}
        onRowClick={(e) => open(e)}
        defaultHiddenColumns={['department', 'hireDate', 'phone']}
        emptyState={{
          icon: UsersRound,
          title: t('hr.employees.emptyTitle'),
          description: t('hr.employees.emptyDescription'),
        }}
        exportOptions={{
          fileName: 'employees',
          fetchAll: (s) => fetchAllEmployees(toListQuery(s)),
        }}
      />

      <EmployeeFormDrawer open={formOpen} onOpenChange={setFormOpen} employee={editing} />
    </>
  )
}
