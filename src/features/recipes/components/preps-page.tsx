import { getRouteApi, useNavigate } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { ChefHat, Plus } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import {
  DataTable,
  type FilterDef,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { usePreps } from '../api/use-recipes'
import type { PrepCosting } from '../schemas/recipe.schema'
import { RecipesTabs } from './recipes-tabs'

const routeApi = getRouteApi('/_app/recipes/preps/')
const DEFAULT_SORT: SortingState = [{ id: 'name', desc: false }]

/** Sub-recipes (sauces, doughs, marinades) with their yield and cost per unit. */
export function PrepsPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const go = useNavigate()

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'status',
        label: t('bo.common.status'),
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
  const query = usePreps(toListQuery(state))
  const open = (id: string) => void go({ to: '/recipes/preps/$prepId', params: { prepId: id } })

  const columns = useMemo<ColumnDef<PrepCosting>[]>(
    () => [
      {
        id: 'name',
        accessorFn: (p) => f.localized(p),
        header: t('bo.preps.columns.name'),
        enableHiding: false,
        meta: { label: t('bo.preps.columns.name'), headerClassName: 'min-w-56' },
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{f.localized(row.original)}</span>
            {!row.original.isActive && <Badge variant="muted">{t('common.inactive')}</Badge>}
          </div>
        ),
      },
      {
        id: 'yield',
        accessorFn: (p) => f.stockQty(p.yieldQty, p.yieldUnit),
        enableSorting: false,
        header: t('bo.preps.columns.yield'),
        meta: { label: t('bo.preps.columns.yield'), align: 'end' },
        cell: ({ row }) => (
          <span className="num">{f.stockQty(row.original.yieldQty, row.original.yieldUnit)}</span>
        ),
      },
      {
        id: 'batchCost',
        accessorKey: 'batchCost',
        header: t('bo.preps.columns.batchCost'),
        meta: { label: t('bo.preps.columns.batchCost'), align: 'end' },
        cell: ({ row }) => <span className="num">{f.money(row.original.batchCost)}</span>,
      },
      {
        id: 'unitCost',
        accessorKey: 'unitCost',
        header: t('bo.preps.columns.unitCost'),
        meta: { label: t('bo.preps.columns.unitCost'), align: 'end' },
        cell: ({ row }) => (
          <span className="num font-medium">
            {f.unitCost(row.original.unitCost, row.original.yieldUnit)}
          </span>
        ),
      },
      {
        id: 'lines',
        accessorFn: (p) => p.lines.length,
        enableSorting: false,
        header: t('bo.preps.columns.lines'),
        meta: { label: t('bo.preps.columns.lines'), align: 'end' },
        cell: ({ row }) => (
          <span className="num text-muted-foreground">{row.original.lines.length}</span>
        ),
      },
      {
        id: 'shelfLife',
        accessorKey: 'shelfLifeHours',
        enableSorting: false,
        header: t('bo.preps.columns.shelfLife'),
        meta: { label: t('bo.preps.columns.shelfLife'), align: 'end' },
        cell: ({ row }) => (
          <span className="num text-muted-foreground">
            {t('bo.preps.hours', { count: row.original.shelfLifeHours })}
          </span>
        ),
      },
      {
        id: 'usedBy',
        accessorKey: 'usedBy',
        header: t('bo.preps.columns.usedBy'),
        meta: { label: t('bo.preps.columns.usedBy'), align: 'end' },
        cell: ({ row }) => <span className="num">{row.original.usedBy}</span>,
      },
    ],
    [t, f],
  )

  return (
    <>
      <PageHeader
        title={t('nav.recipes')}
        description={t('bo.preps.description')}
        breadcrumbs={[
          { label: t('nav.recipes'), to: '/recipes' },
          { label: t('bo.recipes.tabs.preps') },
        ]}
        actions={
          <Can permission={['menu.recipes', 'menu.create']} mode="any">
            <Button onClick={() => open('new')}>
              <Plus />
              {t('bo.preps.new')}
            </Button>
          </Can>
        }
      >
        <RecipesTabs active="preps" />
      </PageHeader>
      <DataTable
        tableId="preps"
        ariaLabel={t('bo.recipes.tabs.preps')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(p) => p.id}
        filters={filters}
        searchPlaceholder={t('bo.preps.search')}
        onRowClick={(p) => open(p.id)}
        emptyState={{ icon: ChefHat, title: t('bo.preps.emptyTitle') }}
      />
    </>
  )
}
