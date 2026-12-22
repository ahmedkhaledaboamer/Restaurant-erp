import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { Building2, Pencil, Plus, Star } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import {
  DataTable,
  type FilterDef,
  RowActions,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { fetchAllBranches, useBranches } from '../api/use-settings'
import type { Branch } from '../schemas/settings.schema'
import { BranchFormDrawer } from './branch-form-drawer'

const routeApi = getRouteApi('/_app/settings/branches')
const DEFAULT_SORT: SortingState = [{ id: 'code', desc: false }]

export function BranchesPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const canEdit = usePermission('settings.edit')
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const [drawer, setDrawer] = useState<{ open: boolean; branch: Branch | null }>({
    open: false,
    branch: null,
  })
  const openEdit = useCallback((branch: Branch | null) => setDrawer({ open: true, branch }), [])

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'status',
        label: t('settings.branches.status'),
        type: 'status',
        options: [
          { value: 'active', label: t('common.active'), dotClassName: 'bg-success' },
          { value: 'inactive', label: t('common.inactive'), dotClassName: 'bg-muted-foreground' },
        ],
      },
    ],
    [t],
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
  const query = useBranches(toListQuery(state))

  const columns = useMemo<ColumnDef<Branch>[]>(
    () => [
      {
        id: 'code',
        accessorKey: 'code',
        header: t('settings.branches.code'),
        meta: { label: t('settings.branches.code') },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium">{row.original.code}</span>
        ),
      },
      {
        id: 'name',
        accessorFn: (b) => locale.localized(b),
        header: t('settings.branches.name'),
        enableHiding: false,
        meta: { label: t('settings.branches.name'), headerClassName: 'min-w-56' },
        cell: ({ row }) => {
          const b = row.original
          return (
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-2 font-medium">
                <span className="truncate">{locale.localized(b)}</span>
                {b.isMain && (
                  <Badge variant="outline" className="gap-1 border-gold/40 text-gold-text">
                    <Star className="fill-current" aria-hidden />
                    {t('settings.branches.main')}
                  </Badge>
                )}
              </div>
              <div
                className="truncate text-xs text-muted-foreground"
                lang={locale.lang === 'ar' ? 'en' : 'ar'}
              >
                {locale.lang === 'ar' ? b.nameEn : b.nameAr}
              </div>
            </div>
          )
        },
      },
      {
        id: 'address',
        accessorKey: 'address',
        enableSorting: false,
        header: t('settings.branches.address'),
        meta: { label: t('settings.branches.address') },
        cell: ({ row }) => (
          <span className="line-clamp-1 max-w-64 text-muted-foreground">
            {row.original.address}
          </span>
        ),
      },
      {
        id: 'manager',
        accessorKey: 'managerName',
        header: t('settings.branches.manager'),
        meta: { label: t('settings.branches.manager') },
        cell: ({ row }) =>
          row.original.managerName || <span className="text-muted-foreground">—</span>,
      },
      {
        id: 'phone',
        accessorKey: 'phone',
        enableSorting: false,
        header: t('settings.branches.phone'),
        meta: { label: t('settings.branches.phone') },
        cell: ({ row }) => (
          <span className="ltr-content num whitespace-nowrap text-muted-foreground">
            {locale.phone(row.original.phone)}
          </span>
        ),
      },
      {
        id: 'tablesCount',
        accessorKey: 'tablesCount',
        header: t('settings.branches.tables'),
        meta: { label: t('settings.branches.tables'), align: 'end' },
        cell: ({ row }) => <span className="num">{locale.number(row.original.tablesCount)}</span>,
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('settings.branches.status'),
        meta: {
          label: t('settings.branches.status'),
          filterId: 'status',
          exportValue: (b) => t(`common.${b.status}`),
        },
        cell: ({ row }) => (
          <Badge variant={row.original.status === 'active' ? 'success' : 'muted'} dot>
            {t(`common.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'actions',
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">{t('table.rowActions')}</span>,
        meta: { fixed: true, headerClassName: 'w-12', cellClassName: 'w-12' },
        cell: ({ row }) => (
          <RowActions
            actions={[
              {
                label: t('common.edit'),
                icon: Pencil,
                onSelect: () => openEdit(row.original),
                permission: 'settings.edit',
              },
            ]}
          />
        ),
      },
    ],
    [t, locale, openEdit],
  )

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold">{t('settings.branches.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('settings.branches.description')}</p>
        </div>
        <Can permission="settings.edit">
          <Button onClick={() => openEdit(null)}>
            <Plus />
            {t('settings.branches.new')}
          </Button>
        </Can>
      </div>
      <DataTable
        tableId="branches"
        ariaLabel={t('settings.branches.title')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(b) => b.id}
        filters={filters}
        searchPlaceholder={t('settings.branches.searchPlaceholder')}
        onRowClick={canEdit ? openEdit : undefined}
        defaultHiddenColumns={['address']}
        emptyState={{
          icon: Building2,
          title: t('settings.branches.emptyTitle'),
          description: t('settings.branches.emptyDescription'),
        }}
        exportOptions={{ fileName: 'branches', fetchAll: (s) => fetchAllBranches(toListQuery(s)) }}
      />
      <BranchFormDrawer
        open={drawer.open}
        onOpenChange={(open) => setDrawer((d) => ({ ...d, open }))}
        branch={drawer.branch}
      />
    </>
  )
}
