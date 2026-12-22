import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Combobox } from '@/components/back-office/combobox'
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
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import { useStoreStock } from '@/features/inventory/api/use-inventory'
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import { ConversionHint, QtyUnitInput } from '@/features/inventory/components/qty-unit-input'
import { fetchAllReturns, useCreateReturn, useReturns } from '../api/use-purchasing'
import {
  RETURN_REASONS,
  type ReturnFormValues,
  returnFormSchema,
  type SupplierReturnRow,
} from '../schemas/purchasing.schema'
import { PurchasingTabs } from './purchasing-tabs'

const routeApi = getRouteApi('/_app/purchasing/returns')
const DEFAULT_SORT: SortingState = [{ id: 'date', desc: true }]

export function ReturnsPage() {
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
        id: 'reason',
        label: t('bo.common.reason'),
        type: 'multiSelect',
        options: RETURN_REASONS.map((r) => ({ value: r, label: t(`bo.reasons.${r}`) })),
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
  const query = useReturns(toListQuery(state))

  const columns = useMemo<ColumnDef<SupplierReturnRow>[]>(
    () => [
      {
        id: 'number',
        accessorKey: 'number',
        header: t('bo.returns.columns.number'),
        enableHiding: false,
        meta: { label: t('bo.returns.columns.number') },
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
        accessorFn: (r) => f.pick(r.supplierNameEn, r.supplierNameAr),
        enableSorting: false,
        header: t('bo.common.supplier'),
        meta: {
          label: t('bo.common.supplier'),
          filterId: 'supplier',
          exportValue: (r) => r.supplierNameEn,
        },
      },
      {
        id: 'store',
        accessorFn: (r) => options.storeName(r.storeId),
        enableSorting: false,
        header: t('bo.common.store'),
        meta: { label: t('bo.common.store') },
        cell: ({ row }) => (
          <span className="text-muted-foreground">{options.storeName(row.original.storeId)}</span>
        ),
      },
      {
        id: 'reason',
        accessorFn: (r) => t(`bo.reasons.${r.reason}`),
        enableSorting: false,
        header: t('bo.common.reason'),
        meta: { label: t('bo.common.reason'), filterId: 'reason' },
        cell: ({ row }) => (
          <Badge variant="outline">{t(`bo.reasons.${row.original.reason}`)}</Badge>
        ),
      },
      {
        id: 'lines',
        accessorFn: (r) =>
          r.lines
            .map((l) => {
              const ing = options.ingredient(l.ingredientId)
              return ing ? `${f.localized(ing)} ${f.stockQty(l.qty, ing.baseUnit)}` : l.ingredientId
            })
            .join(', '),
        enableSorting: false,
        header: t('bo.common.ingredients'),
        meta: { label: t('bo.common.ingredients') },
        cell: ({ row }) => (
          <span className="line-clamp-1 max-w-72 text-muted-foreground">
            {row.original.lines
              .map((l) => {
                const ing = options.ingredient(l.ingredientId)
                return ing
                  ? `${f.localized(ing)} ${f.stockQty(l.qty, ing.baseUnit)}`
                  : l.ingredientId
              })
              .join(f.lang === 'ar' ? '، ' : ', ')}
          </span>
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
    ],
    [t, f, options],
  )

  return (
    <>
      <PageHeader
        title={t('nav.purchasing')}
        description={t('bo.returns.description')}
        breadcrumbs={[
          { label: t('nav.purchasing'), to: '/purchasing' },
          { label: t('bo.purchasing.tabs.returns') },
        ]}
        actions={
          <Can permission={['purchasing.edit', 'inventory.adjustStock']} mode="any">
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t('bo.returns.new')}
            </Button>
          </Can>
        }
      >
        <PurchasingTabs active="returns" />
      </PageHeader>

      <DataTable
        tableId="supplier-returns"
        ariaLabel={t('bo.purchasing.tabs.returns')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(r) => r.id}
        filters={filters}
        searchPlaceholder={t('bo.returns.search')}
        defaultHiddenColumns={['store']}
        emptyState={{ icon: RotateCcw, title: t('bo.returns.emptyTitle') }}
        exportOptions={{
          fileName: 'supplier-returns',
          fetchAll: (st) => fetchAllReturns(toListQuery(st)),
        }}
      />

      <ReturnSheet open={creating} onOpenChange={setCreating} />
    </>
  )
}

const emptyLine = (): ReturnFormValues['lines'][number] => ({
  ingredientId: '',
  qty: '' as unknown as number,
  unit: 'g',
})

function ReturnSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const options = useInventoryOptions(open)
  const create = useCreateReturn()
  const form = useForm<ReturnFormValues>({ resolver: zodResolver(returnFormSchema) })
  const lines = useFieldArray({ control: form.control, name: 'lines' })

  useEffect(() => {
    if (!open) return
    form.reset({
      supplierId: '',
      storeId: options.stores.find((s) => s.kind === 'main')?.id ?? options.stores[0]?.id ?? '',
      reason: 'damaged',
      note: '',
      lines: [emptyLine()],
    })
  }, [open, options.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const [supplierId, storeId] = useWatch({ control: form.control, name: ['supplierId', 'storeId'] })
  const watched = useWatch({ control: form.control, name: 'lines' }) ?? []
  const available = useStoreStock(open ? storeId : null)
  const ingredientOptions = useMemo(
    () =>
      options.ingredientOptions.filter((o) => {
        const ing = options.ingredient(o.value)
        return !supplierId || ing?.defaultSupplierId === supplierId
      }),
    [options, supplierId],
  )

  const onSubmit = form.handleSubmit((values) =>
    create.mutate(
      { ...values, lines: values.lines.filter((l) => l.ingredientId) },
      {
        onSuccess: () => onOpenChange(false),
        onError: (e) => applyFieldErrors(e, form.setError),
      },
    ),
  )
  const linesError = form.formState.errors.lines
  const linesMessage = linesError?.message ?? linesError?.root?.message

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-2xl">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>{t('bo.returns.new')}</SheetTitle>
              <SheetDescription>{t('bo.returns.newDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  control={form.control}
                  name="supplierId"
                  render={({ field, fieldState }) => (
                    <FormItem>
                      <FormLabel>{t('bo.common.supplier')}</FormLabel>
                      <FormControl>
                        <Combobox
                          value={field.value}
                          onChange={field.onChange}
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
                <FormField
                  control={form.control}
                  name="storeId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.returns.fromStore')}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {options.storeOptions.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="reason"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.common.reason')}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {RETURN_REASONS.map((r) => (
                            <SelectItem key={r} value={r}>
                              {t(`bo.reasons.${r}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>

              <div className="space-y-3">
                {lines.fields.map((row, index) => {
                  const line = watched[index]
                  const ing = options.ingredient(line?.ingredientId)
                  const have = ing ? available.data?.get(ing.id) : undefined
                  const errors = form.formState.errors.lines?.[index]
                  return (
                    <div
                      key={row.id}
                      className="grid items-start gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_200px_auto]"
                    >
                      <div>
                        <Combobox
                          value={line?.ingredientId}
                          onChange={(id) => {
                            form.setValue(`lines.${index}.ingredientId`, id)
                            const next = options.ingredient(id)
                            if (next) form.setValue(`lines.${index}.unit`, next.baseUnit)
                          }}
                          options={ingredientOptions}
                          placeholder={t('bo.common.select')}
                          searchPlaceholder={t('bo.common.search')}
                          aria-label={t('bo.common.ingredient')}
                          aria-invalid={Boolean(errors?.ingredientId)}
                        />
                        {ing && have !== undefined && (
                          <p className="num mt-1 text-xs text-muted-foreground">
                            {t('bo.returns.inStore', { qty: f.stockQty(have, ing.baseUnit) })}
                          </p>
                        )}
                      </div>
                      <div>
                        <QtyUnitInput
                          qty={line?.qty ?? ''}
                          unit={line?.unit ?? 'g'}
                          baseUnit={ing?.baseUnit ?? 'g'}
                          disabled={!ing}
                          invalid={Boolean(errors?.qty)}
                          onQtyChange={(v) =>
                            form.setValue(`lines.${index}.qty`, v as unknown as number)
                          }
                          onUnitChange={(u, converted) => {
                            form.setValue(`lines.${index}.unit`, u)
                            form.setValue(`lines.${index}.qty`, converted as unknown as number)
                          }}
                        />
                        <ConversionHint
                          qty={line?.qty ?? ''}
                          unit={line?.unit ?? 'g'}
                          ingredient={ing}
                          className="mt-1"
                        />
                        {errors?.qty?.message && (
                          <p className="mt-1 text-xs text-destructive">{t(errors.qty.message)}</p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t('common.remove')}
                        disabled={lines.fields.length === 1}
                        onClick={() => lines.remove(index)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )
                })}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => lines.append(emptyLine())}
                >
                  <Plus />
                  {t('bo.transfers.addLine')}
                </Button>
                {linesMessage && (
                  <p className="text-sm font-medium text-destructive">{t(linesMessage)}</p>
                )}
              </div>

              <FormField
                control={form.control}
                name="note"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.common.note')}</FormLabel>
                    <FormControl>
                      <Textarea rows={2} maxLength={200} {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <p className="text-xs text-muted-foreground">{t('bo.returns.effect')}</p>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={create.isPending}>
                {t('bo.returns.submit')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
