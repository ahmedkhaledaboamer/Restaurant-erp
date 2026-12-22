import { getRouteApi, useNavigate } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { Plus, Truck } from 'lucide-react'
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
import { fetchAllSuppliers, useSuppliers } from '@/features/purchasing/api/use-purchasing'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { cn } from '@/lib/utils'
import { PAYMENT_TERMS, type SupplierRow } from '../schemas/supplier.schema'
import { Stars, SupplierSheet } from './supplier-sheet'

const routeApi = getRouteApi('/_app/suppliers/')
const DEFAULT_SORT: SortingState = [{ id: 'name', desc: false }]

export function SuppliersPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const go = useNavigate()
  const options = useInventoryOptions()
  const [creating, setCreating] = useState(false)
  useCreateIntent(() => setCreating(true))

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'category',
        label: t('bo.suppliers.fields.categories'),
        type: 'multiSelect',
        options: options.categoryOptions,
      },
      {
        id: 'terms',
        label: t('bo.suppliers.fields.paymentTerms'),
        type: 'multiSelect',
        options: PAYMENT_TERMS.map((term) => ({
          value: term,
          label: t(`bo.suppliers.terms.${term}`),
        })),
      },
      {
        id: 'balance',
        label: t('bo.suppliers.columns.balance'),
        type: 'select',
        options: [
          { value: 'yes', label: t('bo.suppliers.hasBalance') },
          { value: 'no', label: t('bo.suppliers.noBalance') },
        ],
      },
      {
        id: 'status',
        label: t('bo.common.status'),
        type: 'status',
        options: [
          { value: 'active', label: t('bo.suppliers.active'), dotClassName: 'bg-success' },
          { value: 'inactive', label: t('bo.suppliers.inactive'), dotClassName: 'bg-border' },
        ],
      },
    ],
    [t, options.categoryOptions],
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
  const query = useSuppliers(toListQuery(state))

  const columns = useMemo<ColumnDef<SupplierRow>[]>(
    () => [
      {
        id: 'name',
        accessorFn: (s) => f.localized(s),
        header: t('bo.suppliers.columns.name'),
        enableHiding: false,
        meta: {
          label: t('bo.suppliers.columns.name'),
          headerClassName: 'min-w-52',
          exportValue: (s) => s.nameEn,
        },
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-medium">{f.localized(row.original)}</span>
              {!row.original.isActive && (
                <Badge variant="outline">{t('bo.suppliers.inactive')}</Badge>
              )}
            </div>
            <div className="truncate text-xs text-muted-foreground">{row.original.contactName}</div>
          </div>
        ),
      },
      {
        id: 'phone',
        accessorKey: 'phone',
        enableSorting: false,
        header: t('bo.suppliers.fields.phone'),
        meta: { label: t('bo.suppliers.fields.phone') },
        cell: ({ row }) => (
          <a
            href={`tel:${row.original.phone}`}
            dir="ltr"
            className="num whitespace-nowrap hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {f.phone(row.original.phone)}
          </a>
        ),
      },
      {
        id: 'email',
        accessorKey: 'email',
        enableSorting: false,
        header: t('bo.suppliers.fields.email'),
        meta: { label: t('bo.suppliers.fields.email') },
        cell: ({ row }) => <span className="text-muted-foreground">{row.original.email}</span>,
      },
      {
        id: 'trn',
        accessorKey: 'trn',
        enableSorting: false,
        header: t('bo.suppliers.fields.trn'),
        meta: { label: t('bo.suppliers.fields.trn') },
        cell: ({ row }) => <span className="num font-mono text-xs">{row.original.trn}</span>,
      },
      {
        id: 'categories',
        accessorFn: (s) => s.categories.map(options.categoryLabel).join(', '),
        enableSorting: false,
        header: t('bo.suppliers.fields.categories'),
        meta: { label: t('bo.suppliers.fields.categories'), filterId: 'category' },
        cell: ({ row }) => (
          <div className="flex max-w-64 flex-wrap gap-1">
            {row.original.categories.slice(0, 3).map((c) => (
              <Badge key={c} variant="secondary">
                {options.categoryLabel(c)}
              </Badge>
            ))}
            {row.original.categories.length > 3 && (
              <Badge variant="outline">+{row.original.categories.length - 3}</Badge>
            )}
          </div>
        ),
      },
      {
        id: 'terms',
        accessorFn: (s) => t(`bo.suppliers.terms.${s.paymentTerms}`),
        header: t('bo.suppliers.fields.paymentTerms'),
        meta: { label: t('bo.suppliers.fields.paymentTerms'), filterId: 'terms' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {t(`bo.suppliers.terms.${row.original.paymentTerms}`)}
          </span>
        ),
      },
      {
        id: 'balance',
        accessorKey: 'balance',
        header: t('bo.suppliers.columns.balance'),
        meta: { label: t('bo.suppliers.columns.balance'), align: 'end', filterId: 'balance' },
        cell: ({ row }) => (
          <div className="text-end">
            <div
              className={cn(
                'num whitespace-nowrap font-medium',
                row.original.balance <= 0 && 'text-muted-foreground',
              )}
            >
              {f.money(row.original.balance)}
            </div>
            {row.original.overdue > 0 && (
              <div className="num whitespace-nowrap text-xs text-destructive">
                {t('bo.suppliers.overdueAmount', { amount: f.money(row.original.overdue) })}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'lastOrderAt',
        accessorKey: 'lastOrderAt',
        header: t('bo.suppliers.columns.lastOrder'),
        meta: { label: t('bo.suppliers.columns.lastOrder') },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {row.original.lastOrderAt ? f.date(row.original.lastOrderAt) : '—'}
          </span>
        ),
      },
      {
        id: 'rating',
        accessorKey: 'rating',
        header: t('bo.suppliers.fields.rating'),
        meta: { label: t('bo.suppliers.fields.rating') },
        cell: ({ row }) => <Stars value={row.original.rating} />,
      },
    ],
    [t, f, options],
  )

  return (
    <>
      <PageHeader
        title={t('nav.suppliers')}
        description={t('bo.suppliers.description')}
        breadcrumbs={[{ label: t('nav.groups.menuStock') }, { label: t('nav.suppliers') }]}
        actions={
          <Can permission="suppliers.create">
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t('bo.suppliers.new')}
            </Button>
          </Can>
        }
      />

      <DataTable
        tableId="suppliers"
        ariaLabel={t('nav.suppliers')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(s) => s.id}
        filters={filters}
        searchPlaceholder={t('bo.suppliers.search')}
        onRowClick={(s) => void go({ to: '/suppliers/$supplierId', params: { supplierId: s.id } })}
        defaultHiddenColumns={['email', 'trn']}
        emptyState={{ icon: Truck, title: t('bo.suppliers.emptyTitle') }}
        exportOptions={{
          fileName: 'suppliers',
          fetchAll: (st) => fetchAllSuppliers(toListQuery(st)),
        }}
      />

      <SupplierSheet
        supplier={null}
        open={creating}
        onOpenChange={setCreating}
        onSaved={(id) => void go({ to: '/suppliers/$supplierId', params: { supplierId: id } })}
      />
    </>
  )
}
