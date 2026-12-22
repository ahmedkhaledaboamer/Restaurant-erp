import { getRouteApi, useNavigate } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import {
  CalendarClock,
  Eye,
  Package,
  PackageX,
  Pencil,
  Plus,
  SlidersHorizontal,
  TrendingDown,
  Wallet,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/back-office/status-badge'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import {
  DataTable,
  type FilterDef,
  type RowAction,
  RowActions,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Button } from '@/components/ui/button'
import { BoSettingsButton } from '@/features/recipes/components/bo-settings-dialog'
import { useBoSettings } from '@/features/recipes/api/use-recipes'
import { fetchAllStock, useStock, useStockSummary } from '../api/use-inventory'
import { useInventoryOptions } from '../api/use-inventory-options'
import type { StockRow } from '../schemas/inventory.schema'
import { AdjustStockDialog } from './adjust-stock-dialog'
import { IngredientSheet } from './ingredient-sheet'
import { InventoryTabs } from './inventory-tabs'

const routeApi = getRouteApi('/_app/inventory/')
const DEFAULT_SORT: SortingState = [{ id: 'status', desc: false }]

/** Stock overview: every ingredient per store and in total, worst status first. */
export function StockPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const go = useNavigate()
  const options = useInventoryOptions()
  const expiryDays = useBoSettings().data?.expiryWarningDays ?? 7
  const [adjusting, setAdjusting] = useState<{ ingredientId?: string } | null>(null)
  const [editing, setEditing] = useState<StockRow | 'new' | null>(null)

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'store',
        label: t('bo.common.store'),
        type: 'multiSelect',
        options: options.storeOptions,
      },
      {
        id: 'category',
        label: t('bo.inventory.fields.category'),
        type: 'multiSelect',
        options: options.categoryOptions,
      },
      {
        id: 'status',
        label: t('bo.common.status'),
        type: 'status',
        options: [
          { value: 'ok', label: t('bo.status.stock.ok'), dotClassName: 'bg-success' },
          { value: 'low', label: t('bo.status.stock.low'), dotClassName: 'bg-warning' },
          { value: 'out', label: t('bo.status.stock.out'), dotClassName: 'bg-destructive' },
          { value: 'expiring', label: t('bo.status.stock.expiring'), dotClassName: 'bg-info' },
        ],
      },
      {
        id: 'storage',
        label: t('bo.inventory.fields.storage'),
        type: 'multiSelect',
        options: (['dry', 'chilled', 'frozen'] as const).map((s) => ({
          value: s,
          label: t(`bo.inventory.storage.${s}`),
        })),
      },
      {
        id: 'supplier',
        label: t('bo.common.supplier'),
        type: 'multiSelect',
        options: options.supplierOptions,
      },
    ],
    [t, options.storeOptions, options.categoryOptions, options.supplierOptions],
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
  const storeFilter = state.filters.store
  const storeParam =
    Array.isArray(storeFilter) && storeFilter.length ? storeFilter.join(',') : undefined
  const query = useStock(toListQuery(state))
  const summary = useStockSummary(storeParam)

  const getActions = useCallback(
    (row: StockRow): RowAction[] => [
      {
        label: t('bo.common.open'),
        icon: Eye,
        onSelect: () =>
          void go({ to: '/inventory/ingredients/$ingredientId', params: { ingredientId: row.id } }),
      },
      {
        label: t('bo.inventory.adjust.title'),
        icon: SlidersHorizontal,
        permission: 'inventory.adjustStock',
        onSelect: () => setAdjusting({ ingredientId: row.id }),
      },
      {
        label: t('common.edit'),
        icon: Pencil,
        permission: 'inventory.edit',
        onSelect: () => setEditing(row),
      },
    ],
    [t, go],
  )

  const columns = useMemo<ColumnDef<StockRow>[]>(() => {
    const visibleStores = storeParam
      ? options.stores.filter((s) => storeParam.split(',').includes(s.id))
      : options.stores
    return [
      {
        id: 'name',
        accessorFn: (r) => f.localized(r),
        header: t('bo.common.ingredient'),
        enableHiding: false,
        meta: {
          label: t('bo.common.ingredient'),
          headerClassName: 'min-w-52',
          exportValue: (r) => r.nameEn,
        },
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-medium">{f.localized(row.original)}</div>
            <div className="font-mono text-xs text-muted-foreground">{row.original.sku}</div>
          </div>
        ),
      },
      {
        id: 'category',
        accessorFn: (r) => options.categoryLabel(r.category),
        header: t('bo.inventory.fields.category'),
        meta: { label: t('bo.inventory.fields.category'), filterId: 'category' },
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {options.categoryLabel(row.original.category)}
          </span>
        ),
      },
      ...visibleStores.map((s): ColumnDef<StockRow> => ({
        id: `store_${s.id}`,
        accessorFn: (r) => r.byStore[s.id] ?? 0,
        enableSorting: false,
        header: f.localized(s),
        meta: { label: f.localized(s), align: 'end' },
        cell: ({ row }) => {
          const q = row.original.byStore[s.id]
          return (
            <span className="num whitespace-nowrap text-muted-foreground">
              {q ? f.stockQty(q, row.original.baseUnit) : '—'}
            </span>
          )
        },
      })),
      {
        id: 'onHand',
        accessorKey: 'onHand',
        header: t('bo.inventory.columns.onHand'),
        meta: { label: t('bo.inventory.columns.onHand'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap font-medium">
            {f.stockQty(row.original.onHand, row.original.baseUnit)}
          </span>
        ),
      },
      {
        id: 'minStock',
        accessorKey: 'minStock',
        header: t('bo.inventory.columns.minStock'),
        meta: { label: t('bo.inventory.columns.minStock'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap text-muted-foreground">
            {f.stockQty(row.original.minStock, row.original.baseUnit)}
          </span>
        ),
      },
      {
        id: 'avgCost',
        accessorKey: 'avgCost',
        header: t('bo.inventory.columns.avgCost'),
        meta: { label: t('bo.inventory.columns.avgCost'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap">
            {f.unitCost(row.original.avgCost, row.original.baseUnit)}
          </span>
        ),
      },
      {
        id: 'value',
        accessorKey: 'value',
        header: t('bo.common.value'),
        meta: { label: t('bo.common.value'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap font-medium">{f.money(row.original.value)}</span>
        ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('bo.common.status'),
        meta: { label: t('bo.common.status'), filterId: 'status' },
        cell: ({ row }) => <StatusBadge domain="stock" status={row.original.status} />,
      },
      {
        id: 'nearestExpiry',
        accessorKey: 'nearestExpiry',
        header: t('bo.inventory.columns.nearestExpiry'),
        meta: { label: t('bo.inventory.columns.nearestExpiry') },
        cell: ({ row }) => {
          const r = row.original
          if (!r.nearestExpiry) return <span className="text-muted-foreground">—</span>
          return (
            <div className="whitespace-nowrap">
              <div className={r.expiringQty > 0 ? 'text-info' : undefined}>
                {f.date(r.nearestExpiry)}
              </div>
              {r.expiringQty > 0 && (
                <div className="num text-xs text-muted-foreground">
                  {t('bo.inventory.atRisk', { qty: f.stockQty(r.expiringQty, r.baseUnit) })}
                </div>
              )}
            </div>
          )
        },
      },
      {
        id: 'storage',
        accessorFn: (r) => t(`bo.inventory.storage.${r.storage}`),
        enableSorting: false,
        header: t('bo.inventory.fields.storage'),
        meta: { label: t('bo.inventory.fields.storage'), filterId: 'storage' },
      },
      {
        id: 'supplier',
        accessorFn: (r) => f.pick(r.supplierNameEn ?? '', r.supplierNameAr ?? '') || '—',
        enableSorting: false,
        header: t('bo.common.supplier'),
        meta: { label: t('bo.common.supplier'), filterId: 'supplier' },
      },
      {
        id: 'actions',
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">{t('table.rowActions')}</span>,
        meta: { fixed: true, headerClassName: 'w-12', cellClassName: 'w-12' },
        cell: ({ row }) => <RowActions actions={getActions(row.original)} />,
      },
    ]
  }, [t, f, options, storeParam, getActions])

  const s = summary.data
  return (
    <>
      <PageHeader
        title={t('nav.inventory')}
        description={t('bo.inventory.description')}
        breadcrumbs={[{ label: t('nav.groups.menuStock') }, { label: t('nav.inventory') }]}
        actions={
          <>
            <BoSettingsButton />
            <Can permission="inventory.adjustStock">
              <Button variant="outline" onClick={() => setAdjusting({})}>
                <SlidersHorizontal />
                {t('bo.inventory.adjust.title')}
              </Button>
            </Can>
            <Can permission="inventory.create">
              <Button onClick={() => setEditing('new')}>
                <Plus />
                {t('bo.inventory.ingredient.new')}
              </Button>
            </Can>
          </>
        }
      >
        <InventoryTabs active="stock" />
      </PageHeader>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          loading={summary.isPending}
          label={t('bo.inventory.summary.value')}
          value={f.money(s?.totalValue ?? 0)}
          icon={Wallet}
          footer={t('bo.inventory.summary.ingredients', { count: s?.ingredientsCount ?? 0 })}
        />
        <StatCard
          loading={summary.isPending}
          label={t('bo.inventory.summary.low')}
          value={f.num(s?.lowCount ?? 0, 0)}
          icon={TrendingDown}
        />
        <StatCard
          loading={summary.isPending}
          label={t('bo.inventory.summary.out')}
          value={f.num(s?.outCount ?? 0, 0)}
          icon={PackageX}
        />
        <StatCard
          loading={summary.isPending}
          label={t('bo.inventory.summary.expiring', { count: expiryDays })}
          value={f.num(s?.expiringCount ?? 0, 0)}
          icon={CalendarClock}
        />
      </div>

      <DataTable
        tableId="inventory-stock"
        ariaLabel={t('bo.inventory.tabs.stock')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(r) => r.id}
        filters={filters}
        searchPlaceholder={t('bo.inventory.search')}
        onRowClick={(r) =>
          void go({ to: '/inventory/ingredients/$ingredientId', params: { ingredientId: r.id } })
        }
        defaultHiddenColumns={['storage', 'supplier', 'minStock']}
        emptyState={{ icon: Package, title: t('bo.inventory.emptyTitle') }}
        exportOptions={{ fileName: 'stock', fetchAll: (st) => fetchAllStock(toListQuery(st)) }}
      />

      <AdjustStockDialog
        open={adjusting !== null}
        onOpenChange={(o) => !o && setAdjusting(null)}
        ingredientId={adjusting?.ingredientId}
      />
      <IngredientSheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        ingredient={editing === 'new' ? null : editing}
      />
    </>
  )
}
