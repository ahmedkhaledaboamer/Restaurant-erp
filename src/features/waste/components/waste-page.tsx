import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import {
  CalendarDays,
  Carrot,
  Coins,
  ImageIcon,
  ListChecks,
  Plus,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ColumnChart, HBarChart } from '@/components/back-office/charts'
import { Combobox } from '@/components/back-office/combobox'
import { Segmented } from '@/components/back-office/segmented'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import {
  DataTable,
  type FilterDef,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { ImageUpload } from '@/components/shared/image-upload'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import {
  fetchAllWaste,
  useLogWaste,
  useWaste,
  useWasteReport,
} from '@/features/inventory/api/use-inventory'
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import { InventoryTabs } from '@/features/inventory/components/inventory-tabs'
import {
  ConversionHint,
  parseQty,
  QtyUnitInput,
} from '@/features/inventory/components/qty-unit-input'
import { fetchAllAdminItems, menuAdminKeys } from '@/features/menu-management/api/use-menu-admin'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { toIsoDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  WASTE_REASONS,
  type WasteFormValues,
  wasteFormSchema,
  type WasteRow,
} from '../schemas/waste.schema'

const routeApi = getRouteApi('/_app/inventory/waste')
const DEFAULT_SORT: SortingState = [{ id: 'createdAt', desc: true }]
const RANGES = ['7', '30', '90'] as const
type Range = (typeof RANGES)[number]

const daysAgo = (n: number) => toIsoDay(new Date(Date.now() - n * 86_400_000))

/** Waste log (ingredients or whole dishes) with cost by reason, by day and by ingredient. */
export function WastePage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const options = useInventoryOptions()
  const [logging, setLogging] = useState(false)
  useCreateIntent(() => setLogging(true))
  const [range, setRange] = useState<Range>('30')
  const report = useWasteReport(daysAgo(Number(range) - 1), daysAgo(0))

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'reason',
        label: t('bo.common.reason'),
        type: 'multiSelect',
        options: WASTE_REASONS.map((r) => ({ value: r, label: t(`bo.reasons.${r}`) })),
      },
      {
        id: 'kind',
        label: t('bo.waste.kind'),
        type: 'select',
        options: [
          { value: 'ingredient', label: t('bo.waste.kinds.ingredient') },
          { value: 'item', label: t('bo.waste.kinds.item') },
        ],
      },
      {
        id: 'store',
        label: t('bo.common.store'),
        type: 'multiSelect',
        options: options.storeOptions,
      },
      { id: 'date', label: t('bo.common.date'), type: 'dateRange' },
      { id: 'cost', label: t('bo.waste.cost'), type: 'numberRange', unit: 'AED' },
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
  const query = useWaste(toListQuery(state))

  const columns = useMemo<ColumnDef<WasteRow>[]>(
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
        id: 'name',
        accessorFn: (w) => f.pick(w.nameEn, w.nameAr),
        header: t('bo.waste.what'),
        enableHiding: false,
        meta: {
          label: t('bo.waste.what'),
          headerClassName: 'min-w-48',
          exportValue: (w) => w.nameEn,
        },
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            {row.original.photo ? (
              <img
                src={row.original.photo}
                alt=""
                className="size-8 shrink-0 rounded object-cover"
              />
            ) : row.original.kind === 'item' ? (
              <UtensilsCrossed
                className="size-4 shrink-0 text-muted-foreground"
                aria-label={t('bo.waste.kinds.item')}
              />
            ) : (
              <Carrot
                className="size-4 shrink-0 text-muted-foreground"
                aria-label={t('bo.waste.kinds.ingredient')}
              />
            )}
            <span className="font-medium">{f.pick(row.original.nameEn, row.original.nameAr)}</span>
          </div>
        ),
      },
      {
        id: 'qty',
        accessorKey: 'qty',
        enableSorting: false,
        header: t('bo.common.qty'),
        meta: { label: t('bo.common.qty'), align: 'end' },
        cell: ({ row }) => {
          const w = row.original
          return (
            <span className="num whitespace-nowrap">
              {w.kind === 'item'
                ? t('bo.waste.portions', { count: w.qty })
                : f.stockQty(w.qty, w.unit as 'g' | 'ml' | 'piece')}
            </span>
          )
        },
      },
      {
        id: 'reason',
        accessorFn: (w) => t(`bo.reasons.${w.reason}`),
        enableSorting: false,
        header: t('bo.common.reason'),
        meta: { label: t('bo.common.reason'), filterId: 'reason' },
        cell: ({ row }) => (
          <Badge variant="outline">{t(`bo.reasons.${row.original.reason}`)}</Badge>
        ),
      },
      {
        id: 'store',
        accessorFn: (w) => options.storeName(w.storeId),
        enableSorting: false,
        header: t('bo.common.store'),
        meta: { label: t('bo.common.store'), filterId: 'store' },
        cell: ({ row }) => (
          <span className="text-muted-foreground">{options.storeName(row.original.storeId)}</span>
        ),
      },
      {
        id: 'cost',
        accessorKey: 'cost',
        header: t('bo.waste.cost'),
        meta: { label: t('bo.waste.cost'), align: 'end', filterId: 'cost' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap font-medium">{f.money(row.original.cost)}</span>
        ),
      },
      {
        id: 'note',
        accessorKey: 'note',
        enableSorting: false,
        header: t('bo.common.note'),
        meta: { label: t('bo.common.note') },
        cell: ({ row }) => (
          <span className="line-clamp-1 text-muted-foreground">{row.original.note || '—'}</span>
        ),
      },
    ],
    [t, f, options],
  )

  const r = report.data
  const topReason = r?.byReason[0]
  const reasonData = (r?.byReason ?? []).map((x) => ({
    key: x.reason,
    label: t(`bo.reasons.${x.reason}`),
    value: x.cost,
    title: `${t(`bo.reasons.${x.reason}`)} · ${t('bo.waste.entries', { count: x.count })}`,
  }))
  const dayData = (r?.byDay ?? []).map((d) => ({
    key: d.date,
    label: f.date(d.date),
    value: d.cost,
  }))
  const topData = (r?.byIngredient ?? [])
    .slice(0, 8)
    .map((x) => ({ key: x.id, label: f.pick(x.nameEn, x.nameAr), value: x.cost }))

  return (
    <>
      <PageHeader
        title={t('nav.inventory')}
        description={t('bo.waste.description')}
        breadcrumbs={[
          { label: t('nav.inventory'), to: '/inventory' },
          { label: t('bo.inventory.tabs.waste') },
        ]}
        actions={
          <Can permission={['inventory.waste', 'inventory.create']} mode="any">
            <Button onClick={() => setLogging(true)}>
              <Plus />
              {t('bo.waste.log')}
            </Button>
          </Can>
        }
      >
        <InventoryTabs active="waste" />
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{t('bo.waste.report')}</h2>
        <Segmented
          value={range}
          onChange={setRange}
          size="sm"
          aria-label={t('bo.waste.range')}
          options={RANGES.map((d) => ({
            value: d,
            label: t('bo.waste.lastDays', { count: Number(d) }),
          }))}
        />
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          loading={report.isPending}
          label={t('bo.waste.totalCost')}
          value={f.money(r?.totalCost ?? 0)}
          icon={Coins}
        />
        <StatCard
          loading={report.isPending}
          label={t('bo.waste.perDay')}
          value={f.money((r?.totalCost ?? 0) / Number(range))}
          icon={CalendarDays}
        />
        <StatCard
          loading={report.isPending}
          label={t('bo.waste.entriesLabel')}
          value={f.num(r?.entries ?? 0, 0)}
          icon={ListChecks}
        />
        <StatCard
          loading={report.isPending}
          label={t('bo.waste.topReason')}
          value={topReason ? t(`bo.reasons.${topReason.reason}`) : '—'}
          icon={Trash2}
          footer={topReason ? f.money(topReason.cost) : undefined}
        />
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold">{t('bo.waste.byDay')}</h3>
          {report.isPending ? (
            <Skeleton className="h-56 w-full" />
          ) : (
            <ColumnChart
              data={dayData}
              label={t('bo.waste.byDay')}
              format={(n) => f.money(n)}
              axisFormat={(n) => f.num(n, 0)}
              height={220}
            />
          )}
        </Card>
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold">{t('bo.waste.byReason')}</h3>
          {report.isPending ? (
            <Skeleton className="h-56 w-full" />
          ) : reasonData.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              {t('bo.waste.noWaste')}
            </p>
          ) : (
            <HBarChart
              data={reasonData}
              label={t('bo.waste.byReason')}
              format={(n) => f.money(n)}
              axisFormat={(n) => f.num(n, 0)}
              height={220}
            />
          )}
        </Card>
        <Card className="p-5 xl:col-span-2">
          <h3 className="mb-3 text-sm font-semibold">{t('bo.waste.topItems')}</h3>
          {report.isPending ? (
            <Skeleton className="h-56 w-full" />
          ) : topData.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              {t('bo.waste.noWaste')}
            </p>
          ) : (
            <HBarChart
              data={topData}
              label={t('bo.waste.topItems')}
              format={(n) => f.money(n)}
              axisFormat={(n) => f.num(n, 0)}
            />
          )}
        </Card>
      </div>

      <DataTable
        tableId="waste-log"
        ariaLabel={t('bo.waste.logTitle')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(w) => w.id}
        filters={filters}
        searchPlaceholder={t('bo.waste.search')}
        defaultHiddenColumns={['note']}
        emptyState={{ icon: Trash2, title: t('bo.waste.emptyTitle') }}
        exportOptions={{ fileName: 'waste', fetchAll: (st) => fetchAllWaste(toListQuery(st)) }}
      />

      <LogWasteSheet open={logging} onOpenChange={setLogging} />
    </>
  )
}

function LogWasteSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const options = useInventoryOptions(open)
  const log = useLogWaste()
  const items = useQuery({
    queryKey: [...menuAdminKeys.items({ page: 1, pageSize: 10_000 }), 'all'],
    queryFn: () => fetchAllAdminItems({ page: 1, pageSize: 10_000 }),
    enabled: open,
    staleTime: 60_000,
  })
  const form = useForm<WasteFormValues>({ resolver: zodResolver(wasteFormSchema) })

  useEffect(() => {
    if (!open) return
    form.reset({
      kind: 'ingredient',
      ingredientId: null,
      itemId: null,
      sizeId: null,
      storeId: options.stores.find((s) => s.kind === 'kitchen')?.id ?? options.stores[0]?.id ?? '',
      qty: '' as unknown as number,
      unit: 'g',
      reason: 'expired',
      note: '',
      photo: null,
    })
  }, [open, options.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const [kind, ingredientId, itemId, qty, unit] = useWatch({
    control: form.control,
    name: ['kind', 'ingredientId', 'itemId', 'qty', 'unit'],
  })
  const ingredient = options.ingredient(ingredientId)
  const item = items.data?.find((i) => i.id === itemId)
  const itemOptions = (items.data ?? []).map((i) => ({
    value: i.id,
    label: f.localized(i),
    hint: i.hasRecipe ? f.money(i.foodCost) : t('bo.costing.missingRecipe'),
    disabled: !i.hasRecipe,
    keywords: [i.nameEn, i.nameAr],
  }))
  const portions = parseQty(qty)

  const onSubmit = form.handleSubmit((values) =>
    log.mutate(values, {
      onSuccess: () => onOpenChange(false),
      onError: (e) => applyFieldErrors(e, form.setError),
    }),
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>{t('bo.waste.log')}</SheetTitle>
              <SheetDescription>{t('bo.waste.logDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <Segmented
                value={kind}
                onChange={(k) => {
                  form.setValue('kind', k)
                  form.setValue('qty', '' as unknown as number)
                  form.setValue('unit', k === 'item' ? 'piece' : (ingredient?.baseUnit ?? 'g'))
                  form.clearErrors()
                }}
                aria-label={t('bo.waste.kind')}
                className="flex w-full [&>*]:flex-1"
                options={[
                  { value: 'ingredient', label: t('bo.waste.kinds.ingredient'), icon: Carrot },
                  { value: 'item', label: t('bo.waste.kinds.item'), icon: UtensilsCrossed },
                ]}
              />

              {kind === 'ingredient' ? (
                <FormField
                  control={form.control}
                  name="ingredientId"
                  render={({ field, fieldState }) => (
                    <FormItem>
                      <FormLabel>{t('bo.common.ingredient')}</FormLabel>
                      <FormControl>
                        <Combobox
                          value={field.value}
                          onChange={(id) => {
                            field.onChange(id)
                            const ing = options.ingredient(id)
                            if (ing) form.setValue('unit', ing.baseUnit)
                          }}
                          options={options.ingredientOptions}
                          placeholder={t('bo.common.select')}
                          searchPlaceholder={t('bo.common.search')}
                          aria-invalid={Boolean(fieldState.error)}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                  <FormField
                    control={form.control}
                    name="itemId"
                    render={({ field, fieldState }) => (
                      <FormItem>
                        <FormLabel>{t('bo.waste.kinds.item')}</FormLabel>
                        <FormControl>
                          <Combobox
                            value={field.value}
                            onChange={(id) => {
                              field.onChange(id)
                              const next = items.data?.find((i) => i.id === id)
                              form.setValue('sizeId', next?.sizes[0]?.id ?? null)
                            }}
                            options={itemOptions}
                            placeholder={
                              items.isPending ? t('common.loading') : t('bo.common.select')
                            }
                            searchPlaceholder={t('bo.common.search')}
                            aria-invalid={Boolean(fieldState.error)}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {item && item.sizes.length > 0 && (
                    <FormField
                      control={form.control}
                      name="sizeId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t('bo.waste.size')}</FormLabel>
                          <Select value={field.value ?? ''} onValueChange={field.onChange}>
                            <FormControl>
                              <SelectTrigger className="w-36">
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {item.sizes.map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                  {f.localized(s)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </FormItem>
                      )}
                    />
                  )}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="qty"
                  render={({ field, fieldState }) => (
                    <FormItem>
                      <FormLabel>
                        {kind === 'item' ? t('bo.waste.portionsLabel') : t('bo.common.qty')}
                      </FormLabel>
                      <FormControl>
                        {kind === 'item' ? (
                          <Input
                            inputMode="decimal"
                            className="num text-end"
                            aria-invalid={Boolean(fieldState.error) || undefined}
                            value={field.value ?? ''}
                            onChange={field.onChange}
                          />
                        ) : (
                          <QtyUnitInput
                            qty={field.value ?? ''}
                            unit={unit}
                            baseUnit={ingredient?.baseUnit ?? 'g'}
                            disabled={!ingredient}
                            invalid={Boolean(fieldState.error)}
                            onQtyChange={field.onChange}
                            onUnitChange={(u, converted) => {
                              form.setValue('unit', u)
                              field.onChange(converted)
                            }}
                          />
                        )}
                      </FormControl>
                      {kind === 'ingredient' ? (
                        <ConversionHint qty={field.value} unit={unit} ingredient={ingredient} />
                      ) : (
                        item?.hasRecipe &&
                        Number.isFinite(portions) &&
                        portions > 0 && (
                          <p className="num text-xs text-muted-foreground">
                            ≈ {f.money(item.foodCost * portions)} · {t('bo.waste.deductsRecipe')}
                          </p>
                        )
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="storeId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.common.store')}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={t('bo.common.select')} />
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
              </div>

              <FormField
                control={form.control}
                name="reason"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.common.reason')}</FormLabel>
                    <div
                      className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                      role="radiogroup"
                      aria-label={t('bo.common.reason')}
                    >
                      {WASTE_REASONS.map((r) => (
                        <button
                          key={r}
                          type="button"
                          role="radio"
                          aria-checked={field.value === r}
                          onClick={() => field.onChange(r)}
                          className={cn(
                            'h-10 rounded-lg border px-3 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                            field.value === r &&
                              'border-primary bg-primary/5 font-medium text-primary',
                          )}
                        >
                          {t(`bo.reasons.${r}`)}
                        </button>
                      ))}
                    </div>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="photo"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5">
                      <ImageIcon className="size-3.5" />
                      {t('bo.waste.photo')}
                    </FormLabel>
                    <ImageUpload value={field.value} onChange={field.onChange} maxSize={480} />
                  </FormItem>
                )}
              />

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
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={log.isPending}>
                {t('bo.waste.submit')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
