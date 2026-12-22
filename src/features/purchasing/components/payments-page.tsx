import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { Plus, Wallet } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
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
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import { fetchAllPayments, usePayments } from '../api/use-purchasing'
import { PAYMENT_METHODS, type SupplierPaymentRow } from '../schemas/purchasing.schema'
import { PaymentSheet } from './payment-sheet'
import { PurchasingTabs } from './purchasing-tabs'

const routeApi = getRouteApi('/_app/purchasing/payments')
const DEFAULT_SORT: SortingState = [{ id: 'date', desc: true }]

export function PaymentsPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const options = useInventoryOptions()
  const [creating, setCreating] = useState(false)

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'supplier',
        label: t('bo.common.supplier'),
        type: 'multiSelect',
        options: options.supplierOptions,
      },
      {
        id: 'method',
        label: t('bo.payments.columns.method'),
        type: 'multiSelect',
        options: PAYMENT_METHODS.map((m) => ({ value: m, label: t(`bo.payments.methods.${m}`) })),
      },
      { id: 'date', label: t('bo.common.date'), type: 'dateRange' },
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
  const query = usePayments(toListQuery(state))

  const columns = useMemo<ColumnDef<SupplierPaymentRow>[]>(
    () => [
      {
        id: 'number',
        accessorKey: 'number',
        header: t('bo.payments.columns.number'),
        enableHiding: false,
        meta: { label: t('bo.payments.columns.number') },
        cell: ({ row }) => (
          <span className="font-mono text-sm font-medium">{row.original.number}</span>
        ),
      },
      {
        id: 'date',
        accessorKey: 'date',
        header: t('bo.common.date'),
        meta: { label: t('bo.common.date') },
        cell: ({ row }) => <span className="whitespace-nowrap">{f.date(row.original.date)}</span>,
      },
      {
        id: 'supplier',
        accessorFn: (p) => f.pick(p.supplierNameEn, p.supplierNameAr),
        enableSorting: false,
        header: t('bo.common.supplier'),
        meta: {
          label: t('bo.common.supplier'),
          filterId: 'supplier',
          exportValue: (p) => p.supplierNameEn,
        },
      },
      {
        id: 'method',
        accessorFn: (p) => t(`bo.payments.methods.${p.method}`),
        enableSorting: false,
        header: t('bo.payments.columns.method'),
        meta: { label: t('bo.payments.columns.method'), filterId: 'method' },
        cell: ({ row }) => (
          <Badge variant="outline">{t(`bo.payments.methods.${row.original.method}`)}</Badge>
        ),
      },
      {
        id: 'reference',
        accessorKey: 'reference',
        enableSorting: false,
        header: t('bo.payments.reference'),
        meta: { label: t('bo.payments.reference') },
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.reference || '—'}</span>
        ),
      },
      {
        id: 'invoices',
        accessorFn: (p) => p.allocations.length,
        enableSorting: false,
        header: t('bo.payments.columns.invoices'),
        meta: { label: t('bo.payments.columns.invoices'), align: 'end' },
        cell: ({ row }) => <span className="num">{row.original.allocations.length}</span>,
      },
      {
        id: 'amount',
        accessorKey: 'amount',
        header: t('bo.payments.columns.amount'),
        meta: { label: t('bo.payments.columns.amount'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap font-medium">{f.money(row.original.amount)}</span>
        ),
      },
    ],
    [t, f],
  )

  return (
    <>
      <PageHeader
        title={t('nav.purchasing')}
        description={t('bo.payments.description')}
        breadcrumbs={[
          { label: t('nav.purchasing'), to: '/purchasing' },
          { label: t('bo.purchasing.tabs.payments') },
        ]}
        actions={
          <Can permission={['purchasing.edit', 'purchasing.approve']} mode="any">
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t('bo.payments.new')}
            </Button>
          </Can>
        }
      >
        <PurchasingTabs active="payments" />
      </PageHeader>

      <DataTable
        tableId="supplier-payments"
        ariaLabel={t('bo.purchasing.tabs.payments')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(p) => p.id}
        filters={filters}
        searchPlaceholder={t('bo.payments.search')}
        emptyState={{ icon: Wallet, title: t('bo.payments.emptyTitle') }}
        exportOptions={{
          fileName: 'supplier-payments',
          fetchAll: (st) => fetchAllPayments(toListQuery(st)),
        }}
      />

      <PaymentSheet open={creating} onOpenChange={setCreating} />
    </>
  )
}
