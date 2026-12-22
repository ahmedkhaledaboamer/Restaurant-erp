import { getRouteApi, useNavigate } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { AlertTriangle, BookX, Percent, PieChart, UtensilsCrossed } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { HBarChart } from '@/components/back-office/charts'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import {
  DataTable,
  type FilterDef,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAdminCategories } from '@/features/menu-management/api/use-menu-admin'
import { CostPct } from '@/features/menu-management/components/item-badges'
import { fetchAllCosting, useBoSettings, useCosting, useCostingSummary } from '../api/use-recipes'
import type { ItemCosting } from '../schemas/recipe.schema'
import { BoSettingsButton } from './bo-settings-dialog'
import { RecipesTabs } from './recipes-tabs'

const routeApi = getRouteApi('/_app/recipes/')
const DEFAULT_SORT: SortingState = [{ id: 'costPct', desc: true }]

/** Costing overview: worst food cost % first, with cost % by category. */
export function CostingPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const go = useNavigate()
  const categories = useAdminCategories()
  const summary = useCostingSummary()
  const threshold = useBoSettings().data?.costThresholdPct ?? 35

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'category',
        label: t('bo.menu.fields.category'),
        type: 'multiSelect',
        options: (categories.data ?? []).map((c) => ({ value: c.id, label: f.localized(c) })),
      },
      { id: 'costPct', label: t('bo.menu.fields.costPct'), type: 'numberRange', unit: '%' },
      {
        id: 'recipe',
        label: t('bo.costing.recipe'),
        type: 'status',
        options: [
          { value: 'yes', label: t('bo.costing.hasRecipe'), dotClassName: 'bg-success' },
          { value: 'no', label: t('bo.costing.missingRecipe'), dotClassName: 'bg-warning' },
        ],
      },
    ],
    [t, f, categories.data],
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
  const query = useCosting(toListQuery(state))

  const columns = useMemo<ColumnDef<ItemCosting>[]>(() => {
    const category = (id: string) => f.localized(categories.data?.find((c) => c.id === id))
    const money = (
      key: 'price' | 'netPrice' | 'foodCost' | 'margin',
      sortable = true,
    ): ColumnDef<ItemCosting> => ({
      id: key,
      accessorKey: key,
      enableSorting: sortable,
      header: t(`bo.costing.columns.${key}`),
      meta: { label: t(`bo.costing.columns.${key}`), align: 'end' },
      cell: ({ row }) => (
        <span
          className={`num ${key === 'margin' && row.original[key] < 0 ? 'text-destructive' : ''}`}
        >
          {f.money(row.original[key])}
        </span>
      ),
    })
    return [
      {
        id: 'name',
        accessorFn: (r) =>
          f.pick(r.nameEn, r.nameAr) +
          (r.sizeNameEn ? ` · ${f.pick(r.sizeNameEn, r.sizeNameAr ?? '')}` : ''),
        header: t('bo.menu.fields.name'),
        enableHiding: false,
        meta: { label: t('bo.menu.fields.name'), headerClassName: 'min-w-56' },
        cell: ({ row }) => {
          const r = row.original
          return (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{f.pick(r.nameEn, r.nameAr)}</span>
              {r.sizeNameEn && (
                <Badge variant="outline">{f.pick(r.sizeNameEn, r.sizeNameAr ?? '')}</Badge>
              )}
              {!r.hasRecipe && (
                <Badge variant="warning">
                  <BookX />
                  {t('bo.costing.missingRecipe')}
                </Badge>
              )}
            </div>
          )
        },
      },
      {
        id: 'category',
        accessorFn: (r) => category(r.categoryId),
        enableSorting: false,
        header: t('bo.menu.fields.category'),
        meta: { label: t('bo.menu.fields.category'), filterId: 'category' },
        cell: ({ row }) => (
          <span className="text-muted-foreground">{category(row.original.categoryId)}</span>
        ),
      },
      money('price'),
      money('netPrice', false),
      money('foodCost'),
      {
        id: 'costPct',
        accessorKey: 'costPct',
        header: t('bo.menu.fields.costPct'),
        meta: { label: t('bo.menu.fields.costPct'), align: 'end', filterId: 'costPct' },
        cell: ({ row }) => <CostPct value={row.original.costPct} threshold={threshold} />,
      },
      money('margin'),
    ]
  }, [t, f, categories.data, threshold])

  const chartData = (summary.data?.byCategory ?? [])
    .filter((c) => c.items > 0)
    .sort((a, b) => b.avgCostPct - a.avgCostPct)
    .map((c) => ({
      key: c.categoryId,
      label: f.pick(c.nameEn, c.nameAr),
      value: c.avgCostPct,
      title: `${f.pick(c.nameEn, c.nameAr)} · ${t('bo.costing.maxInCategory', { pct: f.pct(c.maxCostPct) })}`,
    }))

  return (
    <>
      <PageHeader
        title={t('nav.recipes')}
        description={t('bo.costing.description')}
        breadcrumbs={[{ label: t('nav.groups.menuStock') }, { label: t('nav.recipes') }]}
        actions={<BoSettingsButton />}
      >
        <RecipesTabs active="costing" />
      </PageHeader>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          loading={summary.isPending}
          label={t('bo.costing.avgCostPct')}
          value={f.pct(summary.data?.avgCostPct)}
          icon={Percent}
          footer={t('bo.costing.targetFooter', { threshold })}
        />
        <StatCard
          loading={summary.isPending}
          label={t('bo.costing.aboveThresholdCount', { threshold })}
          value={f.num(summary.data?.aboveThreshold ?? 0, 0)}
          icon={AlertTriangle}
        />
        <StatCard
          loading={summary.isPending}
          label={t('bo.costing.missingRecipes')}
          value={f.num(summary.data?.missingRecipes ?? 0, 0)}
          icon={BookX}
        />
        <StatCard
          loading={summary.isPending}
          label={t('bo.costing.itemsCosted')}
          value={f.num(summary.data?.items ?? 0, 0)}
          icon={UtensilsCrossed}
        />
      </div>

      <Card className="mb-6 p-5">
        <div className="mb-3 flex items-center gap-2">
          <PieChart className="size-4 text-muted-foreground" />
          <h2 className="text-base font-semibold">{t('bo.costing.byCategory')}</h2>
        </div>
        {summary.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <HBarChart
            data={chartData}
            label={t('bo.costing.byCategory')}
            format={(n) => f.pct(n)}
            axisFormat={(n) => `${f.num(n, 0)}%`}
            threshold={threshold}
            thresholdLabel={t('bo.costing.thresholdLine', { threshold })}
          />
        )}
      </Card>

      <DataTable
        tableId="recipe-costing"
        ariaLabel={t('bo.recipes.tabs.costing')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(r) => `${r.itemId}:${r.sizeId ?? ''}`}
        filters={filters}
        searchPlaceholder={t('bo.costing.search')}
        onRowClick={(r) =>
          void go({
            to: '/menu-management/items/$itemId',
            params: { itemId: r.itemId },
            search: { tab: 'recipe' },
          })
        }
        defaultHiddenColumns={['netPrice']}
        exportOptions={{
          fileName: 'food-costing',
          fetchAll: (s) => fetchAllCosting(toListQuery(s)),
        }}
      />
    </>
  )
}
