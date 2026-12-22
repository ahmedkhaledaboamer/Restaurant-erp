import { getRouteApi, Link } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import {
  ArrowLeft,
  CalendarClock,
  ChefHat,
  Coins,
  Layers,
  LineChart,
  Package,
  Pencil,
  Receipt,
  SlidersHorizontal,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TrendLine } from '@/components/back-office/charts'
import { StatusBadge } from '@/components/back-office/status-badge'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import {
  DataTable,
  type FilterDef,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge, type BadgeProps } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toIsoDay } from '@/lib/format'
import { useIngredient, useMovements } from '../api/use-inventory'
import { useInventoryOptions } from '../api/use-inventory-options'
import {
  type IngredientDetail,
  MOVEMENT_TYPES,
  type MovementType,
  type StockMovement,
} from '../schemas/inventory.schema'
import { AdjustStockDialog } from './adjust-stock-dialog'
import { IngredientSheet } from './ingredient-sheet'

const routeApi = getRouteApi('/_app/inventory/ingredients/$ingredientId')
const DEFAULT_SORT: SortingState = [{ id: 'createdAt', desc: true }]

const MOVEMENT_VARIANT: Record<MovementType, NonNullable<BadgeProps['variant']>> = {
  purchase: 'success',
  sale: 'secondary',
  transfer_in: 'info',
  transfer_out: 'info',
  waste: 'warning',
  adjustment: 'muted',
  count_variance: 'muted',
  return_to_supplier: 'outline',
}

/** "damage:broken jar" → "Damage — broken jar" */
export function useReasonLabel() {
  const { t } = useTranslation()
  return useCallback(
    (reason: string | null) => {
      if (!reason) return '—'
      const [code = '', ...rest] = reason.split(':')
      const label = t(`bo.reasons.${code}`, { defaultValue: code })
      return rest.length ? `${label} — ${rest.join(':')}` : label
    },
    [t],
  )
}

export function IngredientPage() {
  const { ingredientId } = routeApi.useParams()
  const query = useIngredient(ingredientId)
  if (query.isPending)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-1/2" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    )
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return <IngredientView detail={query.data} />
}

function IngredientView({ detail }: { detail: IngredientDetail }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const options = useInventoryOptions()
  const [adjusting, setAdjusting] = useState(false)
  const [editing, setEditing] = useState(false)
  const ing = detail.ingredient
  const unit = ing.baseUnit
  const cover = ing.dailyUsage > 0 ? ing.onHand / ing.dailyUsage : null
  const today = toIsoDay(new Date())

  const stores = Object.entries(ing.byStore)
    .filter(([, q]) => q !== 0)
    .sort((a, b) => b[1] - a[1])
  const maxStore = Math.max(1, ...stores.map(([, q]) => q))
  const batches = detail.batches.filter((b) => b.qty > 1e-6)
  const usedUp = detail.batches.length - batches.length

  const priceData = detail.priceHistory.map((p, i) => ({
    key: `${p.date}-${i}`,
    label: f.date(p.date),
    value: p.price,
    title: `${options.supplierName(p.supplierId)} · ${p.reference}`,
  }))

  return (
    <>
      <PageHeader
        title={f.localized(ing)}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono">{ing.sku}</span>
            <span aria-hidden>·</span>
            <span>{options.categoryLabel(ing.category)}</span>
            <span aria-hidden>·</span>
            <span>{t(`bo.inventory.storage.${ing.storage}`)}</span>
            <StatusBadge domain="stock" status={ing.status} />
            {!ing.isActive && <Badge variant="outline">{t('bo.inventory.inactive')}</Badge>}
          </span>
        }
        breadcrumbs={[{ label: t('nav.inventory'), to: '/inventory' }, { label: f.localized(ing) }]}
        actions={
          <>
            <Button variant="ghost" asChild>
              <Link to="/inventory">
                <ArrowLeft className="rtl:rotate-180" />
                {t('common.back')}
              </Link>
            </Button>
            <Can permission="inventory.edit">
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil />
                {t('common.edit')}
              </Button>
            </Can>
            <Can permission="inventory.adjustStock">
              <Button onClick={() => setAdjusting(true)}>
                <SlidersHorizontal />
                {t('bo.inventory.adjust.title')}
              </Button>
            </Can>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('bo.inventory.columns.onHand')}
          value={<span className="num">{f.stockQty(ing.onHand, unit)}</span>}
          icon={Package}
          footer={t('bo.inventory.detail.minLine', { qty: f.stockQty(ing.minStock, unit) })}
        />
        <StatCard
          label={t('bo.common.value')}
          value={f.money(ing.value)}
          icon={Wallet}
          footer={
            cover === null
              ? t('bo.inventory.detail.noUsage')
              : t('bo.inventory.detail.cover', { count: Math.floor(cover) })
          }
        />
        <StatCard
          label={t('bo.inventory.columns.avgCost')}
          value={<span className="num">{f.unitCost(ing.avgCost, unit)}</span>}
          icon={Coins}
          footer={t('bo.inventory.detail.usage', { qty: f.stockQty(ing.dailyUsage, unit) })}
        />
        <StatCard
          label={t('bo.inventory.fields.lastPrice')}
          value={
            <span className="num">{`${f.money(ing.lastPrice)} / ${f.unit(ing.purchaseUnit)}`}</span>
          }
          icon={Receipt}
          footer={t('bo.inventory.ingredient.factorHint', {
            pack: f.qty(1, ing.purchaseUnit, 0),
            qty: f.stockQty(ing.purchaseFactor, unit),
          })}
        />
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <Card className="p-5">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
            <Layers className="size-4 text-muted-foreground" />
            {t('bo.inventory.detail.byStore')}
          </h2>
          {stores.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('bo.inventory.detail.noStock')}</p>
          ) : (
            <ul className="space-y-3">
              {stores.map(([storeId, q]) => (
                <li key={storeId}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                    <span>{options.storeName(storeId)}</span>
                    <span className="num font-medium">{f.stockQty(q, unit)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(2, (Math.max(q, 0) / maxStore) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5 xl:col-span-2">
          <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
            <LineChart className="size-4 text-muted-foreground" />
            {t('bo.inventory.detail.priceHistory', { unit: f.unit(ing.purchaseUnit) })}
          </h2>
          {priceData.length < 2 ? (
            <p className="text-sm text-muted-foreground">{t('bo.inventory.detail.noPrices')}</p>
          ) : (
            <TrendLine
              data={priceData}
              label={t('bo.inventory.detail.priceHistory', { unit: f.unit(ing.purchaseUnit) })}
              format={(n) => f.money(n)}
              axisFormat={(n) => f.num(n, 0)}
              height={220}
            />
          )}
        </Card>
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between gap-2 p-5 pb-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <CalendarClock className="size-4 text-muted-foreground" />
              {t('bo.inventory.detail.batches')}
            </h2>
            {usedUp > 0 && (
              <span className="text-xs text-muted-foreground">
                {t('bo.inventory.detail.usedUp', { count: usedUp })}
              </span>
            )}
          </div>
          {batches.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted-foreground">
              {t('bo.inventory.detail.noBatches')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('bo.common.store')}</TableHead>
                    <TableHead>{t('bo.inventory.detail.received')}</TableHead>
                    <TableHead>{t('bo.inventory.detail.expiry')}</TableHead>
                    <TableHead className="text-end">{t('bo.inventory.detail.remaining')}</TableHead>
                    <TableHead className="text-end">{t('bo.inventory.detail.unitCost')}</TableHead>
                    <TableHead>{t('bo.common.reference')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batches.map((b) => {
                    const expired = b.expiryDate !== null && b.expiryDate < today
                    return (
                      <TableRow key={b.id}>
                        <TableCell>{options.storeName(b.storeId)}</TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {f.date(b.receivedAt)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {b.expiryDate ? (
                            <span className={expired ? 'font-medium text-destructive' : undefined}>
                              {f.date(b.expiryDate)}
                              {expired && ` · ${t('bo.inventory.detail.expired')}`}
                            </span>
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        <TableCell className="num whitespace-nowrap text-end">
                          {f.stockQty(b.qty, unit)}
                          <span className="text-muted-foreground">
                            {' '}
                            / {f.stockQty(b.receivedQty, unit)}
                          </span>
                        </TableCell>
                        <TableCell className="num whitespace-nowrap text-end">
                          {f.unitCost(b.unitCost, unit)}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {b.source ?? '—'}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
            <ChefHat className="size-4 text-muted-foreground" />
            {t('bo.inventory.detail.usedIn')}
          </h2>
          {detail.usedIn.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('bo.inventory.detail.notUsed')}</p>
          ) : (
            <ul className="divide-y text-sm">
              {detail.usedIn.map((u) => (
                <li
                  key={`${u.kind}:${u.id}`}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <UsageLink usage={u} />
                  <span className="num shrink-0 text-muted-foreground">
                    {f.stockQty(u.qty, unit)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Movements ingredientId={ing.id} unit={unit} />

      <AdjustStockDialog open={adjusting} onOpenChange={setAdjusting} ingredientId={ing.id} />
      <IngredientSheet open={editing} onOpenChange={setEditing} ingredient={ing} />
    </>
  )
}

function UsageLink({ usage }: { usage: IngredientDetail['usedIn'][number] }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const name = f.pick(usage.nameEn, usage.nameAr)
  const kind = <Badge variant="outline">{t(`bo.inventory.detail.usageKind.${usage.kind}`)}</Badge>
  const className = 'flex min-w-0 items-center gap-2 hover:underline'
  if (usage.kind === 'item')
    return (
      <Link
        to="/menu-management/items/$itemId"
        params={{ itemId: usage.id }}
        search={{ tab: 'recipe' }}
        className={className}
      >
        <UtensilsCrossed className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate">{name}</span>
      </Link>
    )
  if (usage.kind === 'prep')
    return (
      <Link to="/recipes/preps/$prepId" params={{ prepId: usage.id }} className={className}>
        <ChefHat className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate">{name}</span>
        {kind}
      </Link>
    )
  return (
    <Link to="/menu-management/modifiers" className={className}>
      <span className="truncate">{name}</span>
      {kind}
    </Link>
  )
}

function Movements({
  ingredientId,
  unit,
}: {
  ingredientId: string
  unit: IngredientDetail['ingredient']['baseUnit']
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const options = useInventoryOptions()
  const reasonLabel = useReasonLabel()
  const salesLabel = useCallback(
    (label: string) => {
      const [from = '', to = from] = label.split('|')
      return t('bo.inventory.movements.salesRef', {
        period: from === to ? f.date(from) : `${f.date(from)} – ${f.date(to)}`,
      })
    },
    [t, f],
  )
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'type',
        label: t('bo.inventory.movements.type'),
        type: 'multiSelect',
        options: MOVEMENT_TYPES.map((m) => ({
          value: m,
          label: t(`bo.inventory.movements.types.${m}`),
        })),
      },
      {
        id: 'store',
        label: t('bo.common.store'),
        type: 'multiSelect',
        options: options.storeOptions,
      },
      { id: 'date', label: t('bo.common.date'), type: 'dateRange' },
    ],
    [t, options.storeOptions],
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
  const query = useMovements(ingredientId, toListQuery(state))

  const columns = useMemo<ColumnDef<StockMovement>[]>(
    () => [
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('bo.common.date'),
        meta: { label: t('bo.common.date') },
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{f.dateTime(row.original.createdAt)}</span>
        ),
      },
      {
        id: 'type',
        accessorFn: (m) => t(`bo.inventory.movements.types.${m.type}`),
        enableSorting: false,
        header: t('bo.inventory.movements.type'),
        meta: { label: t('bo.inventory.movements.type'), filterId: 'type' },
        cell: ({ row }) => (
          <Badge variant={MOVEMENT_VARIANT[row.original.type]}>
            {t(`bo.inventory.movements.types.${row.original.type}`)}
          </Badge>
        ),
      },
      {
        id: 'store',
        accessorFn: (m) => options.storeName(m.storeId),
        enableSorting: false,
        header: t('bo.common.store'),
        meta: { label: t('bo.common.store'), filterId: 'store' },
      },
      {
        id: 'qty',
        accessorKey: 'qty',
        header: t('bo.common.qty'),
        meta: { label: t('bo.common.qty'), align: 'end' },
        cell: ({ row }) => {
          const q = row.original.qty
          return (
            <span
              className={`num whitespace-nowrap font-medium ${q < 0 ? 'text-destructive' : 'text-success'}`}
            >
              {q > 0 ? '+' : q < 0 ? '−' : ''}
              {f.stockQty(Math.abs(q), unit)}
            </span>
          )
        },
      },
      {
        id: 'unitCost',
        accessorKey: 'unitCost',
        enableSorting: false,
        header: t('bo.inventory.detail.unitCost'),
        meta: { label: t('bo.inventory.detail.unitCost'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap">{f.unitCost(row.original.unitCost, unit)}</span>
        ),
      },
      {
        id: 'value',
        accessorKey: 'value',
        header: t('bo.common.value'),
        meta: { label: t('bo.common.value'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap">
            {row.original.value < 0 ? '−' : ''}
            {f.money(Math.abs(row.original.value))}
          </span>
        ),
      },
      {
        id: 'reference',
        accessorFn: (m) => m.reference?.label ?? '',
        enableSorting: false,
        header: t('bo.common.reference'),
        meta: { label: t('bo.common.reference') },
        cell: ({ row }) => {
          const ref = row.original.reference
          if (!ref) return '—'
          return (
            <span className="font-mono text-xs">
              {ref.kind === 'waste'
                ? reasonLabel(ref.label)
                : ref.kind === 'sales'
                  ? salesLabel(ref.label)
                  : ref.label}
            </span>
          )
        },
      },
      {
        id: 'reason',
        accessorFn: (m) => reasonLabel(m.reason),
        enableSorting: false,
        header: t('bo.common.reason'),
        meta: { label: t('bo.common.reason') },
        cell: ({ row }) => (
          <span className="text-muted-foreground">{reasonLabel(row.original.reason)}</span>
        ),
      },
      {
        id: 'user',
        accessorKey: 'userName',
        enableSorting: false,
        header: t('bo.common.by'),
        meta: { label: t('bo.common.by') },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">{row.original.userName}</span>
        ),
      },
    ],
    [t, f, options, unit, reasonLabel, salesLabel],
  )

  return (
    <section aria-labelledby="movements-title">
      <h2 id="movements-title" className="mb-3 text-base font-semibold">
        {t('bo.inventory.movements.title')}
      </h2>
      <DataTable
        tableId="ingredient-movements"
        ariaLabel={t('bo.inventory.movements.title')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(m) => m.id}
        filters={filters}
        searchPlaceholder={t('bo.inventory.movements.search')}
        defaultHiddenColumns={['unitCost']}
        emptyState={{ icon: Layers, title: t('bo.inventory.movements.empty') }}
      />
    </section>
  )
}
