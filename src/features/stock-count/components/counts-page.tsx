import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { CalendarDays, CalendarRange, ClipboardList, EyeOff, Plus, Sun } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/back-office/segmented'
import { StatusBadge } from '@/components/back-office/status-badge'
import { ToggleChips } from '@/components/back-office/toggle-chips'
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import { useCreateCount, useStockCounts } from '@/features/inventory/api/use-inventory'
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import { InventoryTabs } from '@/features/inventory/components/inventory-tabs'
import type { IngredientCategory } from '@/features/inventory/schemas/inventory.schema'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { cn } from '@/lib/utils'
import {
  type CountFormValues,
  countFormSchema,
  type CountTemplate,
  type StockCountListRow,
} from '../schemas/count.schema'

const routeApi = getRouteApi('/_app/inventory/counts/')
const DEFAULT_SORT: SortingState = [{ id: 'createdAt', desc: true }]

/** What each template counts: perishables daily, all fresh & frozen weekly, everything monthly. */
const TEMPLATES: Record<
  CountTemplate,
  { type: 'full' | 'partial'; categories: IngredientCategory[]; blind: boolean }
> = {
  daily: { type: 'partial', categories: ['meat', 'poultry', 'seafood', 'dairy'], blind: false },
  weekly: {
    type: 'partial',
    categories: [
      'meat',
      'poultry',
      'seafood',
      'dairy',
      'produce',
      'fruit',
      'herbs',
      'frozen',
      'beverages',
    ],
    blind: false,
  },
  monthly: { type: 'full', categories: [], blind: true },
}

export function CountsPage() {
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
        id: 'status',
        label: t('bo.common.status'),
        type: 'status',
        options: [
          { value: 'inProgress', label: t('bo.status.count.inProgress'), dotClassName: 'bg-info' },
          { value: 'submitted', label: t('bo.status.count.submitted'), dotClassName: 'bg-warning' },
          { value: 'approved', label: t('bo.status.count.approved'), dotClassName: 'bg-success' },
          { value: 'cancelled', label: t('bo.status.count.cancelled'), dotClassName: 'bg-border' },
        ],
      },
      {
        id: 'type',
        label: t('bo.counts.type'),
        type: 'select',
        options: [
          { value: 'full', label: t('bo.counts.types.full') },
          { value: 'partial', label: t('bo.counts.types.partial') },
        ],
      },
      { id: 'date', label: t('bo.common.date'), type: 'dateRange' },
    ],
    [t],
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
  const query = useStockCounts(toListQuery(state))

  const columns = useMemo<ColumnDef<StockCountListRow>[]>(
    () => [
      {
        id: 'number',
        accessorKey: 'number',
        header: t('bo.counts.columns.number'),
        enableHiding: false,
        meta: { label: t('bo.counts.columns.number') },
        cell: ({ row }) => (
          <div>
            <div className="font-mono text-sm font-medium">{row.original.number}</div>
            <div className="text-xs text-muted-foreground">{row.original.name}</div>
          </div>
        ),
      },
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
        accessorFn: (r) => t(`bo.counts.types.${r.type}`),
        enableSorting: false,
        header: t('bo.counts.type'),
        meta: { label: t('bo.counts.type'), filterId: 'type' },
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <span>{t(`bo.counts.types.${row.original.type}`)}</span>
            {row.original.template && (
              <Badge variant="outline">{t(`bo.counts.templates.${row.original.template}`)}</Badge>
            )}
            {row.original.blind && (
              <Badge variant="muted">
                <EyeOff />
                {t('bo.counts.blind')}
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: 'stores',
        accessorFn: (r) => r.storeIds.map(options.storeName).join(', '),
        enableSorting: false,
        header: t('bo.counts.stores'),
        meta: { label: t('bo.counts.stores') },
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.storeIds.map(options.storeName).join(f.lang === 'ar' ? '، ' : ', ')}
          </span>
        ),
      },
      {
        id: 'progress',
        accessorFn: (r) => `${r.countedCount}/${r.linesCount}`,
        enableSorting: false,
        header: t('bo.counts.columns.progress'),
        meta: { label: t('bo.counts.columns.progress') },
        cell: ({ row }) => {
          const { countedCount: c, linesCount: n } = row.original
          return (
            <div className="flex min-w-28 items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${n ? (c / n) * 100 : 0}%` }}
                />
              </div>
              <span className="num text-xs text-muted-foreground">
                {c}/{n}
              </span>
            </div>
          )
        },
      },
      {
        id: 'varianceValue',
        accessorKey: 'varianceValue',
        header: t('bo.counts.columns.varianceValue'),
        meta: { label: t('bo.counts.columns.varianceValue'), align: 'end' },
        cell: ({ row }) => {
          const r = row.original
          if (r.status === 'inProgress' || r.status === 'cancelled')
            return <span className="text-muted-foreground">—</span>
          const v = r.varianceValue
          return (
            <span className={cn('num whitespace-nowrap font-medium', v < 0 && 'text-destructive')}>
              {v > 0 ? '+' : v < 0 ? '−' : ''}
              {f.money(Math.abs(v))}
            </span>
          )
        },
      },
      {
        id: 'status',
        accessorKey: 'status',
        enableSorting: false,
        header: t('bo.common.status'),
        meta: { label: t('bo.common.status'), filterId: 'status' },
        cell: ({ row }) => <StatusBadge domain="count" status={row.original.status} />,
      },
      {
        id: 'createdBy',
        accessorKey: 'createdByName',
        enableSorting: false,
        header: t('bo.common.by'),
        meta: { label: t('bo.common.by') },
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.createdByName}</span>
        ),
      },
    ],
    [t, f, options],
  )

  return (
    <>
      <PageHeader
        title={t('nav.inventory')}
        description={t('bo.counts.description')}
        breadcrumbs={[
          { label: t('nav.inventory'), to: '/inventory' },
          { label: t('bo.inventory.tabs.counts') },
        ]}
        actions={
          <Can permission={['inventory.count', 'inventory.edit']} mode="any">
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t('bo.counts.new')}
            </Button>
          </Can>
        }
      >
        <InventoryTabs active="counts" />
      </PageHeader>

      <DataTable
        tableId="stock-counts"
        ariaLabel={t('bo.inventory.tabs.counts')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(r) => r.id}
        filters={filters}
        searchPlaceholder={t('bo.counts.search')}
        onRowClick={(r) => void go({ to: '/inventory/counts/$countId', params: { countId: r.id } })}
        emptyState={{ icon: ClipboardList, title: t('bo.counts.emptyTitle') }}
      />

      <NewCountDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(id) => void go({ to: '/inventory/counts/$countId', params: { countId: id } })}
      />
    </>
  )
}

function NewCountDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onCreated: (id: string) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const options = useInventoryOptions(open)
  const create = useCreateCount()
  const form = useForm<CountFormValues>({ resolver: zodResolver(countFormSchema) })

  const applyTemplate = (template: CountTemplate) => {
    const preset = TEMPLATES[template]
    form.setValue('template', template)
    form.setValue('type', preset.type)
    form.setValue('categories', preset.categories)
    form.setValue('blind', preset.blind)
    form.setValue('name', t(`bo.counts.templateNames.${template}`, { date: f.date(new Date()) }))
    form.clearErrors()
  }

  useEffect(() => {
    if (!open) return
    form.reset({
      name: '',
      type: 'partial',
      template: null,
      storeIds: options.stores.map((s) => s.id),
      categories: [],
      blind: false,
    })
    applyTemplate('daily')
  }, [open, options.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const [template, type] = useWatch({ control: form.control, name: ['template', 'type'] })

  const onSubmit = form.handleSubmit((values) =>
    create.mutate(values, {
      onSuccess: (count) => {
        onOpenChange(false)
        onCreated(count.id)
      },
      onError: (e) => applyFieldErrors(e, form.setError),
    }),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="space-y-4" noValidate>
            <DialogHeader>
              <DialogTitle>{t('bo.counts.new')}</DialogTitle>
              <DialogDescription>{t('bo.counts.newDescription')}</DialogDescription>
            </DialogHeader>

            <div
              className="grid gap-2 sm:grid-cols-3"
              role="group"
              aria-label={t('bo.counts.template')}
            >
              {(
                [
                  ['daily', Sun],
                  ['weekly', CalendarDays],
                  ['monthly', CalendarRange],
                ] as const
              ).map(([key, Icon]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={template === key}
                  onClick={() => applyTemplate(key)}
                  className={cn(
                    'rounded-lg border p-3 text-start transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                    template === key && 'border-primary bg-primary/5',
                  )}
                >
                  <Icon className="mb-1.5 size-4 text-primary" />
                  <div className="text-sm font-medium">{t(`bo.counts.templates.${key}`)}</div>
                  <div className="text-xs text-muted-foreground">
                    {t(`bo.counts.templateHints.${key}`)}
                  </div>
                </button>
              ))}
            </div>

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('bo.counts.name')}</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('bo.counts.type')}</FormLabel>
                  <div>
                    <Segmented
                      value={field.value}
                      onChange={(v) => {
                        field.onChange(v)
                        form.setValue('template', null)
                      }}
                      aria-label={t('bo.counts.type')}
                      options={[
                        { value: 'full', label: t('bo.counts.types.full') },
                        { value: 'partial', label: t('bo.counts.types.partial') },
                      ]}
                    />
                  </div>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="storeIds"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('bo.counts.stores')}</FormLabel>
                  <ToggleChips
                    value={field.value ?? []}
                    onChange={field.onChange}
                    options={options.storeOptions}
                    aria-label={t('bo.counts.stores')}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />

            {type === 'partial' && (
              <FormField
                control={form.control}
                name="categories"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.counts.categories')}</FormLabel>
                    <ToggleChips
                      value={field.value ?? []}
                      onChange={(v) => {
                        field.onChange(v)
                        form.setValue('template', null)
                      }}
                      options={options.categoryOptions}
                      aria-label={t('bo.counts.categories')}
                    />
                    <FormDescription>{t('bo.counts.categoriesHint')}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="blind"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between gap-4 space-y-0 rounded-lg border p-3">
                  <div>
                    <FormLabel>{t('bo.counts.blind')}</FormLabel>
                    <FormDescription>{t('bo.counts.blindHint')}</FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={create.isPending}>
                {t('bo.counts.start')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
