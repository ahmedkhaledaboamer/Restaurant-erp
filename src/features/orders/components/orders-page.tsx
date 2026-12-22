import { getRouteApi, Link } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { Ban, Bike, Eye, KanbanSquare, ReceiptText } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import {
  DataTable,
  type FilterDef,
  RowActions,
  type TableQueryState,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { presetRange } from '@/components/shared/data-table/date-presets'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { opsApi } from '@/services/api'
import { useFloor, useOrdersList, useStaffOptions } from '../api/use-ops'
import { useOrderEvents } from '../api/use-order-events'
import type { OrderListRow } from '../schemas/ops.schema'
import {
  ORDER_SOURCES,
  PAYMENT_METHODS,
  POS_ORDER_STATUSES,
  POS_ORDER_TYPES,
} from '../schemas/order.schema'
import {
  ORDER_TYPE_ICON,
  OfflineBadge,
  OrderStatusBadge,
  OrderTypeLabel,
  PaymentMethodBadge,
} from './order-badges'
import { OrderDetailsSheet } from './order-details-sheet'

const route = getRouteApi('/_app/orders/')
const DEFAULT_SORT: SortingState = [{ id: 'createdAt', desc: true }]

const STATUS_DOT: Record<(typeof POS_ORDER_STATUSES)[number], string> = {
  open: 'bg-info',
  sent_to_kitchen: 'bg-warning',
  partially_paid: 'bg-primary',
  paid: 'bg-success',
  cancelled: 'bg-destructive',
}

function useOrderFilters(): FilterDef[] {
  const { t } = useTranslation()
  const staff = useStaffOptions()
  const floor = useFloor()
  return useMemo<FilterDef[]>(
    () => [
      { id: 'createdAt', label: t('orders.columns.date'), type: 'dateRange' },
      {
        id: 'type',
        label: t('orders.columns.type'),
        type: 'multiSelect',
        options: POS_ORDER_TYPES.map((v) => ({
          value: v,
          label: t(`ops.type.${v}`),
          icon: ORDER_TYPE_ICON[v],
        })),
      },
      {
        id: 'source',
        label: t('orders.columns.source'),
        type: 'multiSelect',
        options: ORDER_SOURCES.map((v) => ({ value: v, label: t(`ops.source.${v}`) })),
      },
      {
        id: 'status',
        label: t('orders.columns.status'),
        type: 'multiSelect',
        options: POS_ORDER_STATUSES.map((v) => ({
          value: v,
          label: t(`ops.status.${v}`),
          dotClassName: STATUS_DOT[v],
        })),
      },
      {
        id: 'paymentMethod',
        label: t('orders.columns.payment'),
        type: 'multiSelect',
        options: PAYMENT_METHODS.map((v) => ({ value: v, label: t(`ops.method.${v}`) })),
      },
      {
        id: 'cashier',
        label: t('orders.columns.cashier'),
        type: 'multiSelect',
        options: (staff.data?.cashiers ?? []).map((s) => ({ value: s.id, label: s.name })),
      },
      {
        id: 'waiter',
        label: t('orders.columns.waiter'),
        type: 'multiSelect',
        options: (staff.data?.waiters ?? []).map((s) => ({ value: s.id, label: s.name })),
      },
      {
        id: 'table',
        label: t('orders.columns.table'),
        type: 'multiSelect',
        options: [...(floor.data?.tables ?? [])]
          .sort((a, b) => a.number - b.number)
          .map((tb) => ({
            value: String(tb.number),
            label: t('tables.table', { number: tb.number }),
          })),
      },
      {
        id: 'voids',
        label: t('orders.columns.voids'),
        type: 'select',
        options: [
          { value: 'yes', label: t('orders.filters.withVoids') },
          { value: 'no', label: t('orders.filters.withoutVoids') },
        ],
      },
      {
        id: 'total',
        label: t('orders.columns.total'),
        type: 'numberRange',
        unit: t('common.currency'),
      },
    ],
    [t, staff.data, floor.data],
  )
}

function useOrderColumns(onView: (order: OrderListRow) => void) {
  const { t } = useTranslation()
  const locale = useLocale()
  return useMemo<ColumnDef<OrderListRow>[]>(
    () => [
      {
        id: 'number',
        accessorKey: 'number',
        header: t('orders.columns.number'),
        meta: { label: t('orders.columns.number'), exportValue: (o) => o.number },
        cell: ({ row }) => (
          <span className="flex items-center gap-2 font-semibold tabular-nums">
            #{row.original.number}
            {row.original.offline && <OfflineBadge />}
          </span>
        ),
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('orders.columns.date'),
        meta: {
          label: t('orders.columns.date'),
          filterId: 'createdAt',
          exportValue: (o) => locale.dateTime(o.createdAt),
          headerClassName: 'min-w-32',
        },
        cell: ({ row }) => (
          <div className="leading-tight">
            <div className="num whitespace-nowrap font-medium">
              {locale.date(row.original.createdAt)}
            </div>
            <div className="num whitespace-nowrap text-xs text-muted-foreground">
              {locale.time(row.original.createdAt)}
            </div>
          </div>
        ),
      },
      {
        id: 'type',
        accessorKey: 'type',
        enableSorting: false,
        header: t('orders.columns.type'),
        meta: {
          label: t('orders.columns.type'),
          filterId: 'type',
          exportValue: (o) => t(`ops.type.${o.type}`),
        },
        cell: ({ row }) => <OrderTypeLabel type={row.original.type} source={row.original.source} />,
      },
      {
        id: 'source',
        accessorKey: 'source',
        enableSorting: false,
        header: t('orders.columns.source'),
        meta: {
          label: t('orders.columns.source'),
          filterId: 'source',
          exportValue: (o) => t(`ops.source.${o.source}`),
        },
        cell: ({ row }) => t(`ops.source.${row.original.source}`),
      },
      {
        id: 'table',
        accessorFn: (o) => o.tableNumber,
        header: t('orders.columns.table'),
        meta: {
          label: t('orders.columns.table'),
          filterId: 'table',
          exportValue: (o) => o.tableNumber ?? '',
        },
        cell: ({ row }) =>
          row.original.tableNumber != null ? `T${row.original.tableNumber}` : '—',
      },
      {
        id: 'customer',
        accessorFn: (o) => o.customer?.name ?? '',
        enableSorting: false,
        header: t('orders.columns.customer'),
        meta: { label: t('orders.columns.customer'), exportValue: (o) => o.customer?.name ?? '' },
        cell: ({ row }) =>
          row.original.customer ? (
            <div className="leading-tight">
              <div className="max-w-40 truncate font-medium">{row.original.customer.name}</div>
              <div className="num text-xs text-muted-foreground" dir="ltr">
                {locale.phone(row.original.customer.phone)}
              </div>
            </div>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        enableSorting: false,
        header: t('orders.columns.status'),
        meta: {
          label: t('orders.columns.status'),
          filterId: 'status',
          exportValue: (o) => t(`ops.status.${o.status}`),
        },
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5">
            <OrderStatusBadge status={row.original.status} />
            {row.original.hasVoids && row.original.status !== 'cancelled' && (
              <Ban className="size-4 text-destructive" aria-label={t('orders.filters.withVoids')} />
            )}
          </span>
        ),
      },
      {
        id: 'paymentMethod',
        accessorKey: 'paymentMethod',
        enableSorting: false,
        header: t('orders.columns.payment'),
        meta: {
          label: t('orders.columns.payment'),
          filterId: 'paymentMethod',
          exportValue: (o) => (o.paymentMethod ? t(`ops.method.${o.paymentMethod}`) : ''),
        },
        cell: ({ row }) => <PaymentMethodBadge method={row.original.paymentMethod} />,
      },
      {
        id: 'cashier',
        accessorFn: (o) => o.cashier?.name ?? '',
        enableSorting: false,
        header: t('orders.columns.cashier'),
        meta: {
          label: t('orders.columns.cashier'),
          filterId: 'cashier',
          exportValue: (o) => o.cashier?.name ?? '',
        },
        cell: ({ row }) => row.original.cashier?.name ?? '—',
      },
      {
        id: 'waiter',
        accessorFn: (o) => o.waiter?.name ?? '',
        enableSorting: false,
        header: t('orders.columns.waiter'),
        meta: {
          label: t('orders.columns.waiter'),
          filterId: 'waiter',
          exportValue: (o) => o.waiter?.name ?? '',
        },
        cell: ({ row }) => row.original.waiter?.name ?? '—',
      },
      {
        id: 'itemsCount',
        accessorKey: 'itemsCount',
        header: t('orders.columns.items'),
        meta: { label: t('orders.columns.items'), align: 'end' },
        cell: ({ row }) => <span className="tabular-nums">{row.original.itemsCount}</span>,
      },
      {
        id: 'total',
        accessorFn: (o) => o.totals.total,
        header: t('orders.columns.total'),
        meta: {
          label: t('orders.columns.total'),
          filterId: 'total',
          align: 'end',
          exportValue: (o) => o.totals.total,
        },
        cell: ({ row }) => (
          <span
            className={cn(
              'font-semibold tabular-nums',
              row.original.status === 'cancelled' && 'text-muted-foreground line-through',
            )}
          >
            {locale.currency(row.original.totals.total)}
          </span>
        ),
      },
      {
        id: 'actions',
        enableSorting: false,
        header: () => <span className="sr-only">{t('table.rowActions')}</span>,
        meta: { fixed: true, headerClassName: 'w-12', cellClassName: 'w-12' },
        cell: ({ row }) => (
          <RowActions
            actions={[
              { label: t('orders.details.view'), icon: Eye, onSelect: () => onView(row.original) },
            ]}
          />
        ),
      },
    ],
    [t, locale, onView],
  )
}

const PRESETS = {
  todayDelivery: (): TableQueryState['filters'] => ({
    type: ['delivery'],
    createdAt: presetRange('today'),
  }),
  voided: (): TableQueryState['filters'] => ({ voids: 'yes' }),
}

/** Back-office orders list: every order from every channel, with filters and a details drawer. */
export function OrdersPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('orders.title'))
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const canExport = usePermission('orders.export')
  const filters = useOrderFilters()
  useOrderEvents()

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
  const query = useOrdersList(toListQuery(state))
  const orderId = typeof search.orderId === 'string' ? search.orderId : null
  const view = useCallback(
    (order: OrderListRow) =>
      void navigate({ search: (s: TableSearch) => ({ ...s, orderId: order.id }) }),
    [navigate],
  )
  const columns = useOrderColumns(view)

  const applyPreset = (key: keyof typeof PRESETS) =>
    setState({ ...state, page: 1, q: '', filters: PRESETS[key]() })
  const isPreset = (key: keyof typeof PRESETS) =>
    JSON.stringify(state.filters) === JSON.stringify(PRESETS[key]())

  return (
    <>
      <PageHeader
        title={t('orders.title')}
        description={t('orders.description')}
        actions={
          <Can permission="orders.view">
            <Button asChild variant="outline" size="lg">
              <Link to="/orders/delivery" data-testid="orders-delivery-board">
                <KanbanSquare />
                {t('orders.delivery.title')}
              </Link>
            </Button>
          </Can>
        }
      />
      <DataTable
        tableId="orders"
        ariaLabel={t('orders.title')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(o) => o.id}
        filters={filters}
        searchPlaceholder={t('orders.searchPlaceholder')}
        onRowClick={view}
        defaultHiddenColumns={['source', 'cashier', 'itemsCount']}
        toolbarExtra={
          <div className="flex gap-1.5">
            <Button
              size="sm"
              variant={isPreset('todayDelivery') ? 'soft' : 'outline'}
              className="h-8"
              onClick={() => applyPreset('todayDelivery')}
              data-testid="orders-preset-delivery"
            >
              <Bike />
              {t('orders.presets.todayDelivery')}
            </Button>
            <Button
              size="sm"
              variant={isPreset('voided') ? 'soft' : 'outline'}
              className="h-8"
              onClick={() => applyPreset('voided')}
              data-testid="orders-preset-voided"
            >
              <Ban />
              {t('orders.presets.voided')}
            </Button>
          </div>
        }
        emptyState={{
          icon: ReceiptText,
          title: t('orders.empty.title'),
          description: t('orders.empty.description'),
        }}
        exportOptions={
          canExport
            ? {
                fileName: 'orders',
                fetchAll: (s) =>
                  opsApi
                    .orders({ ...toListQuery(s), page: 1, pageSize: 10_000 })
                    .then((r) => r.data),
              }
            : undefined
        }
      />
      <OrderDetailsSheet
        orderId={orderId}
        onClose={() =>
          void navigate({
            search: (s: TableSearch) => {
              const next = { ...s }
              delete next.orderId
              return next
            },
            replace: true,
          })
        }
      />
    </>
  )
}
