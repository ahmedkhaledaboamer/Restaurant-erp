import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { FileText, Plus, Wallet } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Combobox } from '@/components/back-office/combobox'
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
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import { TERM_DAYS, type PaymentTerms } from '@/features/suppliers/schemas/supplier.schema'
import { toIsoDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import { fetchAllInvoices, useCreateInvoice, useInvoices, useReceipts } from '../api/use-purchasing'
import {
  INVOICE_STATUSES,
  type InvoiceFormValues,
  invoiceFormSchema,
  type SupplierInvoiceRow,
} from '../schemas/purchasing.schema'
import { PaymentSheet } from './payment-sheet'
import { PurchasingTabs } from './purchasing-tabs'

const routeApi = getRouteApi('/_app/purchasing/invoices')
const DEFAULT_SORT: SortingState = [{ id: 'invoiceDate', desc: true }]
const DOTS = {
  unpaid: 'bg-info',
  partiallyPaid: 'bg-warning',
  paid: 'bg-success',
  overdue: 'bg-destructive',
}

const addDays = (iso: string, days: number) =>
  toIsoDay(new Date(Date.parse(`${iso}T12:00:00+04:00`) + days * 86_400_000))

export function InvoicesPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const options = useInventoryOptions()
  const [creating, setCreating] = useState(false)
  const [paying, setPaying] = useState<SupplierInvoiceRow | null>(null)

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'status',
        label: t('bo.common.status'),
        type: 'multiSelect',
        options: INVOICE_STATUSES.map((s) => ({
          value: s,
          label: t(`bo.status.invoice.${s}`),
          dotClassName: DOTS[s],
        })),
      },
      {
        id: 'supplier',
        label: t('bo.common.supplier'),
        type: 'multiSelect',
        options: options.supplierOptions,
      },
      { id: 'date', label: t('bo.invoices.columns.invoiceDate'), type: 'dateRange' },
      { id: 'due', label: t('bo.invoices.columns.dueDate'), type: 'dateRange' },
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
  const query = useInvoices(toListQuery(state))

  const getActions = useCallback(
    (inv: SupplierInvoiceRow): RowAction[] => [
      {
        label: t('bo.invoices.pay'),
        icon: Wallet,
        permission: 'purchasing.edit',
        hidden: inv.balance <= 0.004,
        onSelect: () => setPaying(inv),
      },
    ],
    [t],
  )

  const columns = useMemo<ColumnDef<SupplierInvoiceRow>[]>(
    () => [
      {
        id: 'number',
        accessorKey: 'number',
        header: t('bo.invoices.columns.number'),
        enableHiding: false,
        meta: { label: t('bo.invoices.columns.number') },
        cell: ({ row }) => (
          <span className="font-mono text-sm font-medium">{row.original.number}</span>
        ),
      },
      {
        id: 'supplier',
        accessorFn: (i) => f.pick(i.supplierNameEn, i.supplierNameAr),
        enableSorting: false,
        header: t('bo.common.supplier'),
        meta: {
          label: t('bo.common.supplier'),
          filterId: 'supplier',
          exportValue: (i) => i.supplierNameEn,
        },
      },
      {
        id: 'invoiceDate',
        accessorKey: 'invoiceDate',
        header: t('bo.invoices.columns.invoiceDate'),
        meta: { label: t('bo.invoices.columns.invoiceDate') },
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{f.date(row.original.invoiceDate)}</span>
        ),
      },
      {
        id: 'dueDate',
        accessorKey: 'dueDate',
        header: t('bo.invoices.columns.dueDate'),
        meta: { label: t('bo.invoices.columns.dueDate'), filterId: 'due' },
        cell: ({ row }) => (
          <span
            className={cn(
              'whitespace-nowrap',
              row.original.status === 'overdue' && 'font-medium text-destructive',
            )}
          >
            {f.date(row.original.dueDate)}
          </span>
        ),
      },
      {
        id: 'grns',
        accessorFn: (i) => i.grnIds.length,
        enableSorting: false,
        header: t('bo.invoices.columns.receipts'),
        meta: { label: t('bo.invoices.columns.receipts'), align: 'end' },
        cell: ({ row }) => <span className="num">{row.original.grnIds.length}</span>,
      },
      {
        id: 'total',
        accessorKey: 'total',
        header: t('bo.common.total'),
        meta: { label: t('bo.common.total'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap">{f.money(row.original.total)}</span>
        ),
      },
      {
        id: 'paid',
        accessorKey: 'paid',
        enableSorting: false,
        header: t('bo.invoices.columns.paid'),
        meta: { label: t('bo.invoices.columns.paid'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap text-muted-foreground">
            {f.money(row.original.paid)}
          </span>
        ),
      },
      {
        id: 'balance',
        accessorKey: 'balance',
        header: t('bo.invoices.columns.balance'),
        meta: { label: t('bo.invoices.columns.balance'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap font-medium">{f.money(row.original.balance)}</span>
        ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        enableSorting: false,
        header: t('bo.common.status'),
        meta: { label: t('bo.common.status'), filterId: 'status' },
        cell: ({ row }) => <StatusBadge domain="invoice" status={row.original.status} />,
      },
      {
        id: 'actions',
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">{t('table.rowActions')}</span>,
        meta: { fixed: true, headerClassName: 'w-12', cellClassName: 'w-12' },
        cell: ({ row }) => <RowActions actions={getActions(row.original)} />,
      },
    ],
    [t, f, getActions],
  )

  return (
    <>
      <PageHeader
        title={t('nav.purchasing')}
        description={t('bo.invoices.description')}
        breadcrumbs={[
          { label: t('nav.purchasing'), to: '/purchasing' },
          { label: t('bo.purchasing.tabs.invoices') },
        ]}
        actions={
          <Can permission={['purchasing.edit', 'purchasing.approve']} mode="any">
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t('bo.invoices.new')}
            </Button>
          </Can>
        }
      >
        <PurchasingTabs active="invoices" />
      </PageHeader>

      <DataTable
        tableId="supplier-invoices"
        ariaLabel={t('bo.purchasing.tabs.invoices')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(i) => i.id}
        filters={filters}
        searchPlaceholder={t('bo.invoices.search')}
        defaultHiddenColumns={['grns', 'paid']}
        emptyState={{ icon: FileText, title: t('bo.invoices.emptyTitle') }}
        exportOptions={{
          fileName: 'supplier-invoices',
          fetchAll: (st) => fetchAllInvoices(toListQuery(st)),
        }}
      />

      <InvoiceSheet open={creating} onOpenChange={setCreating} />
      <PaymentSheet
        open={paying !== null}
        onOpenChange={(o) => !o && setPaying(null)}
        supplierId={paying?.supplierId}
        invoiceId={paying?.id}
      />
    </>
  )
}

function InvoiceSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const options = useInventoryOptions(open)
  const create = useCreateInvoice()
  const form = useForm<InvoiceFormValues>({ resolver: zodResolver(invoiceFormSchema) })

  useEffect(() => {
    if (!open) return
    const today = toIsoDay(new Date())
    form.reset({ number: '', supplierId: '', grnIds: [], invoiceDate: today, dueDate: today })
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const [supplierId, grnIds, invoiceDate] = useWatch({
    control: form.control,
    name: ['supplierId', 'grnIds', 'invoiceDate'],
  })
  const receipts = useReceipts(
    { page: 1, pageSize: 100, filters: { supplier: [supplierId], invoiced: 'no' } },
    open && Boolean(supplierId),
  )
  const list = receipts.data?.data ?? []
  const selected = list.filter((g) => grnIds?.includes(g.id))
  const total = selected.reduce((s, g) => s + g.total, 0)

  const setDue = (supplier: string, date: string) => {
    const terms = options.data?.suppliers.find((s) => s.id === supplier)?.paymentTerms as
      PaymentTerms | undefined
    if (date) form.setValue('dueDate', addDays(date, TERM_DAYS[terms ?? 'net30']))
  }

  const onSubmit = form.handleSubmit((values) =>
    create.mutate(values, {
      onSuccess: () => onOpenChange(false),
      onError: (e) => applyFieldErrors(e, form.setError),
    }),
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-xl">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>{t('bo.invoices.new')}</SheetTitle>
              <SheetDescription>{t('bo.invoices.newDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <FormField
                control={form.control}
                name="supplierId"
                render={({ field, fieldState }) => (
                  <FormItem>
                    <FormLabel>{t('bo.common.supplier')}</FormLabel>
                    <FormControl>
                      <Combobox
                        value={field.value}
                        onChange={(id) => {
                          field.onChange(id)
                          form.setValue('grnIds', [])
                          setDue(id, form.getValues('invoiceDate'))
                        }}
                        options={options.supplierOptions}
                        placeholder={t('bo.common.select')}
                        searchPlaceholder={t('bo.common.search')}
                        aria-invalid={Boolean(fieldState.error)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  control={form.control}
                  name="number"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.invoices.columns.number')}</FormLabel>
                      <FormControl>
                        <Input dir="ltr" className="font-mono" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="invoiceDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.invoices.columns.invoiceDate')}</FormLabel>
                      <FormControl>
                        <Input
                          type="date"
                          {...field}
                          onChange={(e) => {
                            field.onChange(e)
                            setDue(form.getValues('supplierId'), e.target.value)
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="dueDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.invoices.columns.dueDate')}</FormLabel>
                      <FormControl>
                        <Input type="date" min={invoiceDate} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="grnIds"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.invoices.receiptsLabel')}</FormLabel>
                    {!supplierId ? (
                      <p className="rounded-lg bg-muted/50 p-4 text-sm text-muted-foreground">
                        {t('bo.payments.pickSupplier')}
                      </p>
                    ) : receipts.isPending ? (
                      <Skeleton className="h-32 w-full" />
                    ) : list.length === 0 ? (
                      <p className="rounded-lg bg-muted/50 p-4 text-sm text-muted-foreground">
                        {t('bo.invoices.noReceipts')}
                      </p>
                    ) : (
                      <ul className="divide-y rounded-lg border">
                        {list.map((g) => {
                          const checked = field.value?.includes(g.id) ?? false
                          return (
                            <li key={g.id}>
                              <label className="flex cursor-pointer items-center gap-3 p-3 hover:bg-accent/50">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={(v) =>
                                    field.onChange(
                                      v
                                        ? [...(field.value ?? []), g.id]
                                        : (field.value ?? []).filter((x) => x !== g.id),
                                    )
                                  }
                                />
                                <span className="flex-1">
                                  <span className="font-mono text-sm">{g.number}</span>
                                  <span className="ms-2 text-xs text-muted-foreground">
                                    {f.date(g.receivedAt)}
                                    {g.poNumber && ` · ${g.poNumber}`}
                                  </span>
                                </span>
                                <span className="num text-sm font-medium">{f.money(g.total)}</span>
                              </label>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
            </SheetBody>
            <SheetFooter className="items-center">
              <span className="me-auto text-sm">
                {t('bo.invoices.totalLine', { count: selected.length })}{' '}
                <span className="num font-semibold">{f.money(total)}</span>
              </span>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={create.isPending}>
                {t('bo.invoices.submit')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
