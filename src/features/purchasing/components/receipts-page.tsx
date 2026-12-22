import { getRouteApi, Link } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { AlertTriangle, PackageCheck, Plus } from 'lucide-react'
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
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import { cn } from '@/lib/utils'
import { fetchAllReceipts, useReceipts } from '../api/use-purchasing'
import { priceChangePct } from '../lib/po-totals'
import type { GoodsReceiptRow } from '../schemas/purchasing.schema'
import { PurchasingTabs } from './purchasing-tabs'

const routeApi = getRouteApi('/_app/purchasing/receipts/')
const DEFAULT_SORT: SortingState = [{ id: 'receivedAt', desc: true }]

export function ReceiptsPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const options = useInventoryOptions()
  const [openId, setOpenId] = useState<string | null>(null)

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'supplier',
        label: t('bo.common.supplier'),
        type: 'multiSelect',
        options: options.supplierOptions,
      },
      {
        id: 'invoiced',
        label: t('bo.receipts.invoiced'),
        type: 'select',
        options: [
          { value: 'yes', label: t('bo.receipts.invoicedYes') },
          { value: 'no', label: t('bo.receipts.invoicedNo') },
        ],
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
  const query = useReceipts(toListQuery(state))
  const opened = query.data?.data.find((g) => g.id === openId) ?? null

  const columns = useMemo<ColumnDef<GoodsReceiptRow>[]>(
    () => [
      {
        id: 'number',
        accessorKey: 'number',
        header: t('bo.receipts.columns.number'),
        enableHiding: false,
        meta: { label: t('bo.receipts.columns.number') },
        cell: ({ row }) => (
          <span className="font-mono text-sm font-medium">{row.original.number}</span>
        ),
      },
      {
        id: 'receivedAt',
        accessorKey: 'receivedAt',
        header: t('bo.common.date'),
        meta: { label: t('bo.common.date') },
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{f.dateTime(row.original.receivedAt)}</span>
        ),
      },
      {
        id: 'supplier',
        accessorFn: (g) => f.pick(g.supplierNameEn, g.supplierNameAr),
        enableSorting: false,
        header: t('bo.common.supplier'),
        meta: {
          label: t('bo.common.supplier'),
          filterId: 'supplier',
          exportValue: (g) => g.supplierNameEn,
        },
      },
      {
        id: 'po',
        accessorFn: (g) => g.poNumber ?? '',
        enableSorting: false,
        header: t('bo.receipts.columns.po'),
        meta: { label: t('bo.receipts.columns.po') },
        cell: ({ row }) =>
          row.original.poId ? (
            <Link
              to="/purchasing/orders/$poId"
              params={{ poId: row.original.poId }}
              className="font-mono text-xs hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {row.original.poNumber}
            </Link>
          ) : (
            <Badge variant="outline">{t('bo.receipts.noPo')}</Badge>
          ),
      },
      {
        id: 'supplierRef',
        accessorKey: 'supplierRef',
        enableSorting: false,
        header: t('bo.receipts.supplierRef'),
        meta: { label: t('bo.receipts.supplierRef') },
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.supplierRef || '—'}</span>
        ),
      },
      {
        id: 'flags',
        accessorFn: (g) => `${g.priceChanges}/${g.damaged}`,
        enableSorting: false,
        header: t('bo.receipts.columns.checks'),
        meta: { label: t('bo.receipts.columns.checks') },
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.priceChanges > 0 && (
              <Badge variant="warning">
                {t('bo.receipts.priceDiffs', { count: row.original.priceChanges })}
              </Badge>
            )}
            {row.original.damaged > 0 && (
              <Badge variant="destructive">{t('bo.receipts.damagedBadge')}</Badge>
            )}
            {!row.original.priceChanges && !row.original.damaged && (
              <span className="text-muted-foreground">—</span>
            )}
          </div>
        ),
      },
      {
        id: 'total',
        accessorKey: 'total',
        header: t('bo.purchasing.columns.totalVat'),
        meta: { label: t('bo.purchasing.columns.totalVat'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap font-medium">{f.money(row.original.total)}</span>
        ),
      },
      {
        id: 'invoiced',
        accessorFn: (g) =>
          g.invoiceId ? t('bo.receipts.invoicedYes') : t('bo.receipts.invoicedNo'),
        enableSorting: false,
        header: t('bo.receipts.invoiced'),
        meta: { label: t('bo.receipts.invoiced'), filterId: 'invoiced' },
        cell: ({ row }) =>
          row.original.invoiceId ? (
            <Badge variant="success">{t('bo.receipts.invoicedYes')}</Badge>
          ) : (
            <Badge variant="muted">{t('bo.receipts.invoicedNo')}</Badge>
          ),
      },
      {
        id: 'receivedBy',
        accessorKey: 'receivedByName',
        enableSorting: false,
        header: t('bo.common.by'),
        meta: { label: t('bo.common.by') },
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.receivedByName}</span>
        ),
      },
    ],
    [t, f],
  )

  return (
    <>
      <PageHeader
        title={t('nav.purchasing')}
        description={t('bo.receipts.description')}
        breadcrumbs={[
          { label: t('nav.purchasing'), to: '/purchasing' },
          { label: t('bo.purchasing.tabs.receipts') },
        ]}
        actions={
          <Can permission={['purchasing.edit', 'inventory.create']} mode="any">
            <Button asChild>
              <Link to="/purchasing/receipts/new">
                <Plus />
                {t('bo.receipts.direct')}
              </Link>
            </Button>
          </Can>
        }
      >
        <PurchasingTabs active="receipts" />
      </PageHeader>

      <DataTable
        tableId="goods-receipts"
        ariaLabel={t('bo.purchasing.tabs.receipts')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(g) => g.id}
        filters={filters}
        searchPlaceholder={t('bo.receipts.search')}
        onRowClick={(g) => setOpenId(g.id)}
        defaultHiddenColumns={['supplierRef', 'receivedBy']}
        emptyState={{ icon: PackageCheck, title: t('bo.receipts.emptyTitle') }}
        exportOptions={{
          fileName: 'goods-receipts',
          fetchAll: (st) => fetchAllReceipts(toListQuery(st)),
        }}
      />

      <Sheet open={opened !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="sm:max-w-2xl">
          {opened && (
            <>
              <SheetHeader>
                <SheetTitle className="font-mono">{opened.number}</SheetTitle>
                <SheetDescription>
                  {f.pick(opened.supplierNameEn, opened.supplierNameAr)} ·{' '}
                  {options.storeName(opened.storeId)} · {f.dateTime(opened.receivedAt)}
                </SheetDescription>
              </SheetHeader>
              <SheetBody className="space-y-4">
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('bo.common.ingredient')}</TableHead>
                        <TableHead className="text-end">{t('bo.receipts.received')}</TableHead>
                        <TableHead className="text-end">{t('bo.receipts.damaged')}</TableHead>
                        <TableHead className="text-end">{t('bo.receipts.actualPrice')}</TableHead>
                        <TableHead>{t('bo.receipts.expiry')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {opened.lines.map((l) => {
                        const pct =
                          l.poPrice !== null ? priceChangePct(l.poPrice, l.unitPrice) : null
                        const changed = pct !== null && Math.abs(pct) >= 0.1
                        return (
                          <TableRow
                            key={`${l.ingredientId}-${l.poLineId}`}
                            className={cn(changed && 'bg-warning/5')}
                          >
                            <TableCell className="font-medium">
                              {f.localized(options.ingredient(l.ingredientId)) || l.ingredientId}
                            </TableCell>
                            <TableCell className="num whitespace-nowrap text-end">
                              {f.qty(l.receivedQty, l.purchaseUnit)}
                              {l.orderedQty > 0 && (
                                <span className="text-muted-foreground">
                                  {' '}
                                  / {f.num(l.orderedQty)}
                                </span>
                              )}
                            </TableCell>
                            <TableCell
                              className={cn(
                                'num text-end',
                                l.damagedQty > 0 && 'font-medium text-destructive',
                              )}
                            >
                              {l.damagedQty ? f.num(l.damagedQty) : '—'}
                            </TableCell>
                            <TableCell className="num whitespace-nowrap text-end">
                              {f.money(l.unitPrice)}
                              {changed && (
                                <div
                                  className={cn(
                                    'flex items-center justify-end gap-1 text-xs',
                                    pct > 0 ? 'text-destructive' : 'text-success',
                                  )}
                                >
                                  <AlertTriangle className="size-3" />
                                  {pct > 0 ? '+' : ''}
                                  {f.pct(pct)}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground">
                              {l.expiryDate ? f.date(l.expiryDate) : '—'}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
                <dl className="ms-auto w-64 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">{t('bo.purchasing.editor.subtotal')}</dt>
                    <dd className="num">{f.money(opened.subtotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">
                      {t('bo.purchasing.editor.vat', { rate: 5 })}
                    </dt>
                    <dd className="num">{f.money(opened.vat)}</dd>
                  </div>
                  <div className="flex justify-between border-t pt-1 font-semibold">
                    <dt>{t('bo.common.total')}</dt>
                    <dd className="num">{f.money(opened.total)}</dd>
                  </div>
                </dl>
                {opened.note && <p className="rounded-lg bg-muted/50 p-3 text-sm">{opened.note}</p>}
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}
