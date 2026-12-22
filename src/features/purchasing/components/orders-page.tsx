import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { Mail, MessageCircle, Plus, ShoppingCart, Sparkles } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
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
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import { BoSettingsButton } from '@/features/recipes/components/bo-settings-dialog'
import { toIsoDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import { fetchAllOrders, usePurchaseOrders } from '../api/use-purchasing'
import type { PurchaseOrderRow } from '../schemas/purchasing.schema'
import { PurchasingTabs } from './purchasing-tabs'

const routeApi = getRouteApi('/_app/purchasing/')
const DEFAULT_SORT: SortingState = [{ id: 'orderDate', desc: true }]

const PO_STATUS_DOTS: Record<string, string> = {
  draft: 'bg-muted-foreground',
  pendingApproval: 'bg-warning',
  sent: 'bg-info',
  partiallyReceived: 'bg-primary',
  received: 'bg-success',
  cancelled: 'bg-border',
}

export function OrdersPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const go = useNavigate()
  const options = useInventoryOptions()
  const today = toIsoDay(new Date())

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'status',
        label: t('bo.common.status'),
        type: 'multiSelect',
        options: Object.keys(PO_STATUS_DOTS).map((s) => ({
          value: s,
          label: t(`bo.status.po.${s}`),
          dotClassName: PO_STATUS_DOTS[s],
        })),
      },
      {
        id: 'supplier',
        label: t('bo.common.supplier'),
        type: 'multiSelect',
        options: options.supplierOptions,
      },
      { id: 'date', label: t('bo.purchasing.columns.orderDate'), type: 'dateRange' },
      { id: 'total', label: t('bo.common.total'), type: 'numberRange', unit: 'AED' },
    ],
    [t, options.supplierOptions],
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
  const query = usePurchaseOrders(toListQuery(state))

  const columns = useMemo<ColumnDef<PurchaseOrderRow>[]>(
    () => [
      {
        id: 'number',
        accessorKey: 'number',
        header: t('bo.purchasing.columns.number'),
        enableHiding: false,
        meta: { label: t('bo.purchasing.columns.number') },
        cell: ({ row }) => (
          <span className="font-mono text-sm font-medium">{row.original.number}</span>
        ),
      },
      {
        id: 'supplier',
        accessorFn: (p) => f.pick(p.supplierNameEn, p.supplierNameAr),
        header: t('bo.common.supplier'),
        meta: {
          label: t('bo.common.supplier'),
          filterId: 'supplier',
          exportValue: (p) => p.supplierNameEn,
        },
        cell: ({ row }) => (
          <span className="font-medium">
            {f.pick(row.original.supplierNameEn, row.original.supplierNameAr)}
          </span>
        ),
      },
      {
        id: 'orderDate',
        accessorKey: 'orderDate',
        header: t('bo.purchasing.columns.orderDate'),
        meta: { label: t('bo.purchasing.columns.orderDate') },
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{f.date(row.original.orderDate)}</span>
        ),
      },
      {
        id: 'expectedDate',
        accessorKey: 'expectedDate',
        header: t('bo.purchasing.columns.expectedDate'),
        meta: { label: t('bo.purchasing.columns.expectedDate') },
        cell: ({ row }) => {
          const p = row.original
          const late =
            (p.status === 'sent' || p.status === 'partiallyReceived') && p.expectedDate < today
          return (
            <span className={cn('whitespace-nowrap', late && 'font-medium text-destructive')}>
              {f.date(p.expectedDate)}
              {late && ` · ${t('bo.purchasing.late')}`}
            </span>
          )
        },
      },
      {
        id: 'store',
        accessorFn: (p) => options.storeName(p.storeId),
        enableSorting: false,
        header: t('bo.purchasing.columns.deliverTo'),
        meta: { label: t('bo.purchasing.columns.deliverTo') },
        cell: ({ row }) => (
          <span className="text-muted-foreground">{options.storeName(row.original.storeId)}</span>
        ),
      },
      {
        id: 'lines',
        accessorKey: 'linesCount',
        enableSorting: false,
        header: t('bo.common.ingredients'),
        meta: { label: t('bo.common.ingredients'), align: 'end' },
        cell: ({ row }) => <span className="num">{row.original.linesCount}</span>,
      },
      {
        id: 'total',
        accessorKey: 'total',
        header: t('bo.purchasing.columns.totalVat'),
        meta: { label: t('bo.purchasing.columns.totalVat'), align: 'end', filterId: 'total' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap font-medium">{f.money(row.original.total)}</span>
        ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        enableSorting: false,
        header: t('bo.common.status'),
        meta: { label: t('bo.common.status'), filterId: 'status' },
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5">
            <StatusBadge domain="po" status={row.original.status} />
            {row.original.sentVia === 'whatsapp' ? (
              <MessageCircle className="size-3.5 text-muted-foreground" aria-label="WhatsApp" />
            ) : row.original.sentVia === 'email' ? (
              <Mail
                className="size-3.5 text-muted-foreground"
                aria-label={t('bo.purchasing.send.email')}
              />
            ) : null}
          </span>
        ),
      },
    ],
    [t, f, options, today],
  )

  return (
    <>
      <PageHeader
        title={t('nav.purchasing')}
        description={t('bo.purchasing.description')}
        breadcrumbs={[{ label: t('nav.groups.menuStock') }, { label: t('nav.purchasing') }]}
        actions={
          <>
            <BoSettingsButton />
            <Button variant="outline" asChild>
              <Link to="/purchasing/reorder">
                <Sparkles />
                {t('bo.purchasing.tabs.reorder')}
              </Link>
            </Button>
            <Can permission="purchasing.create">
              <Button asChild>
                <Link to="/purchasing/orders/$poId" params={{ poId: 'new' }}>
                  <Plus />
                  {t('bo.purchasing.newOrder')}
                </Link>
              </Button>
            </Can>
          </>
        }
      >
        <PurchasingTabs active="orders" />
      </PageHeader>

      <DataTable
        tableId="purchase-orders"
        ariaLabel={t('bo.purchasing.tabs.orders')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(p) => p.id}
        filters={filters}
        searchPlaceholder={t('bo.purchasing.search')}
        onRowClick={(p) => void go({ to: '/purchasing/orders/$poId', params: { poId: p.id } })}
        defaultHiddenColumns={['store']}
        emptyState={{ icon: ShoppingCart, title: t('bo.purchasing.emptyTitle') }}
        exportOptions={{
          fileName: 'purchase-orders',
          fetchAll: (st) => fetchAllOrders(toListQuery(st)),
        }}
      />
    </>
  )
}
