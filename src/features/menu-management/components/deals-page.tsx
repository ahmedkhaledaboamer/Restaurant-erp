import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarRange, Clock, Gift, Layers, Pencil, Percent, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { type ComboOption, Combobox } from '@/components/back-office/combobox'
import { Segmented } from '@/components/back-office/segmented'
import { StatusBadge } from '@/components/back-office/status-badge'
import { ToggleChips } from '@/components/back-office/toggle-chips'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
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
import { Switch } from '@/components/ui/switch'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import {
  useAdminCategories,
  useAdminItems,
  useDeals,
  useDeleteDeal,
  useSaveDeal,
} from '../api/use-menu-admin'
import {
  type AdminMenuItem,
  DEAL_KINDS,
  dealFormSchema,
  type DealFormValues,
  type DealKind,
  type DealRow,
} from '../schemas/menu-admin.schema'
import { MenuTabs } from './menu-tabs'

const KIND_ICON = { combo: Layers, bogo: Gift, happyHour: Percent } as const
const ALL_ITEMS = { page: 1, pageSize: 500, sort: [{ id: 'name', desc: false }] }

export function DealsPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const confirm = useConfirm()
  const query = useDeals()
  const remove = useDeleteDeal()
  const [editing, setEditing] = useState<DealRow | 'new' | null>(null)

  return (
    <>
      <PageHeader
        title={t('nav.menu')}
        description={t('bo.menu.deals.description')}
        breadcrumbs={[
          { label: t('nav.menu'), to: '/menu-management' },
          { label: t('bo.menu.tabs.deals') },
        ]}
        actions={
          <Can permission="menu.create">
            <Button onClick={() => setEditing('new')}>
              <Plus />
              {t('bo.menu.deals.new')}
            </Button>
          </Can>
        }
      >
        <MenuTabs active="deals" />
      </PageHeader>

      {query.isPending ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState icon={Gift} title={t('bo.menu.deals.emptyTitle')} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {query.data.map((d) => {
            const Icon = KIND_ICON[d.kind]
            return (
              <Card key={d.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start gap-3">
                  <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{f.localized(d)}</div>
                    <div className="text-xs text-muted-foreground">
                      {t(`bo.menu.deals.kinds.${d.kind}`)}
                    </div>
                  </div>
                  <StatusBadge domain="deal" status={d.status} />
                </div>
                <p className="text-sm text-muted-foreground">{describeDeal(d, t, f)}</p>
                {(d.startsOn || d.endsOn) && (
                  <div className="num flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarRange className="size-3.5" />
                    {d.startsOn ? f.date(d.startsOn) : '…'} – {d.endsOn ? f.date(d.endsOn) : '…'}
                  </div>
                )}
                <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                  <div className="text-sm">
                    {d.saving > 0 ? (
                      <>
                        <span className="text-muted-foreground">{t('bo.menu.deals.saves')} </span>
                        <span className="num font-semibold text-success">{f.money(d.saving)}</span>
                        {d.regularPrice > 0 && (
                          <span className="num text-xs text-muted-foreground">
                            {' '}
                            ({f.pct((d.saving / d.regularPrice) * 100, 0)})
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </div>
                  <div className="flex">
                    <Can permission="menu.edit">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setEditing(d)}
                        aria-label={t('bo.menu.deals.editNamed', { name: f.localized(d) })}
                      >
                        <Pencil />
                      </Button>
                    </Can>
                    <Can permission="menu.delete">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={async () => {
                          const ok = await confirm({
                            title: t('bo.menu.deals.deleteTitle', { name: f.localized(d) }),
                            confirmLabel: t('common.delete'),
                            destructive: true,
                          })
                          if (ok) remove.mutate(d.id)
                        }}
                        aria-label={t('bo.menu.deals.deleteNamed', { name: f.localized(d) })}
                      >
                        <Trash2 />
                      </Button>
                    </Can>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <DealSheet
        deal={editing === 'new' ? null : editing}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      />
    </>
  )
}

function describeDeal(
  d: DealRow,
  t: (k: string, o?: Record<string, unknown>) => string,
  f: ReturnType<typeof useBoFormat>,
) {
  if (d.kind === 'combo')
    return t('bo.menu.deals.comboSummary', { count: d.components.length, price: f.money(d.price) })
  if (d.kind === 'bogo') return t('bo.menu.deals.bogoSummary', { buy: d.buyQty, get: d.getQty })
  return t('bo.menu.deals.happySummary', {
    pct: d.discountPct,
    from: d.window?.from ?? '',
    to: d.window?.to ?? '',
  })
}

const emptyDeal = (kind: DealKind): DealFormValues => ({
  kind,
  nameEn: '',
  nameAr: '',
  isActive: true,
  startsOn: null,
  endsOn: null,
  components: [],
  price: 0,
  buyQty: 1,
  getQty: 1,
  itemIds: [],
  discountPct: 20,
  categoryIds: [],
  days: [0, 1, 2, 3, 4, 5, 6],
  timed: kind === 'happyHour',
  window: { from: '15:00', to: '18:00' },
})

function DealSheet({
  deal,
  open,
  onOpenChange,
}: {
  deal: DealRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const save = useSaveDeal()
  const items = useAdminItems(ALL_ITEMS)
  const categories = useAdminCategories()
  const form = useForm<DealFormValues>({
    resolver: zodResolver(dealFormSchema),
    defaultValues: emptyDeal('combo'),
  })
  const components = useFieldArray({ control: form.control, name: 'components' })
  const v = useWatch({ control: form.control }) as DealFormValues
  const itemById = useMemo(
    () => new Map((items.data?.data ?? []).map((i) => [i.id, i])),
    [items.data],
  )
  const itemOptions = useMemo<ComboOption[]>(
    () =>
      (items.data?.data ?? []).map((i) => ({
        value: i.id,
        label: f.localized(i),
        hint: f.money(i.price),
      })),
    [items.data, f],
  )

  useEffect(() => {
    if (!open) return
    form.reset(
      deal
        ? {
            kind: deal.kind,
            nameEn: deal.nameEn,
            nameAr: deal.nameAr,
            isActive: deal.isActive,
            startsOn: deal.startsOn,
            endsOn: deal.endsOn,
            components: deal.components.map((c) => ({ ...c })),
            price: deal.price,
            buyQty: deal.buyQty || 1,
            getQty: deal.getQty || 1,
            itemIds: deal.itemIds,
            discountPct: deal.discountPct || 20,
            categoryIds: deal.categoryIds,
            days: deal.days.length ? deal.days : [0, 1, 2, 3, 4, 5, 6],
            timed: Boolean(deal.window),
            window: deal.window ?? { from: '15:00', to: '18:00' },
          }
        : emptyDeal('combo'),
    )
  }, [open, deal]) // eslint-disable-line react-hooks/exhaustive-deps

  const priceOf = (item: AdminMenuItem | undefined, sizeId: string | null) =>
    item ? (item.sizes.find((s) => s.id === sizeId)?.price ?? item.price) : 0
  const preview = useMemo(() => {
    if (v.kind === 'combo') {
      const regular = (v.components ?? []).reduce(
        (s, c) => s + priceOf(itemById.get(c.itemId), c.sizeId) * (Number(c.qty) || 0),
        0,
      )
      return { regular, saving: regular - (Number(v.price) || 0) }
    }
    if (v.kind === 'bogo') {
      const prices = (v.itemIds ?? [])
        .map((id) => priceOf(itemById.get(id), null))
        .filter((p) => p > 0)
      const cheapest = prices.length ? Math.min(...prices) : 0
      return {
        regular: cheapest * ((Number(v.buyQty) || 0) + (Number(v.getQty) || 0)),
        saving: cheapest * (Number(v.getQty) || 0),
      }
    }
    const scope = (items.data?.data ?? []).filter(
      (i) => v.itemIds?.includes(i.id) || v.categoryIds?.includes(i.categoryId),
    )
    const avg = scope.length ? scope.reduce((s, i) => s + i.price, 0) / scope.length : 0
    return { regular: avg, saving: (avg * (Number(v.discountPct) || 0)) / 100 }
  }, [v, itemById, items.data])

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(
      { id: deal?.id ?? null, values },
      { onSuccess: () => onOpenChange(false), onError: (e) => applyFieldErrors(e, form.setError) },
    ),
  )

  const itemPicker = (
    <FormField
      control={form.control}
      name="itemIds"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t('bo.menu.deals.items')}</FormLabel>
          <div className="flex flex-wrap gap-1.5">
            {field.value.map((id) => (
              <Badge key={id} variant="outline" className="gap-1 pe-1">
                {f.localized(itemById.get(id))}
                <button
                  type="button"
                  onClick={() => field.onChange(field.value.filter((x) => x !== id))}
                  aria-label={t('common.remove')}
                  className="rounded p-0.5 hover:bg-accent"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
          <Combobox
            value=""
            placeholder={t('bo.menu.deals.addItem')}
            options={itemOptions.filter((o) => !field.value.includes(o.value))}
            onChange={(id) => field.onChange([...field.value, id])}
          />
          <FormMessage />
        </FormItem>
      )}
    />
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-xl">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col">
            <SheetHeader>
              <SheetTitle>{deal ? t('bo.menu.deals.edit') : t('bo.menu.deals.new')}</SheetTitle>
              <SheetDescription>{t('bo.menu.deals.formDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <FormField
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.menu.deals.kind')}</FormLabel>
                    <Segmented
                      className="flex w-full"
                      value={field.value}
                      onChange={(k) => {
                        field.onChange(k)
                        if (k === 'happyHour') form.setValue('timed', true)
                      }}
                      options={DEAL_KINDS.map((k) => ({
                        value: k,
                        label: t(`bo.menu.deals.kinds.${k}`),
                        icon: KIND_ICON[k],
                      }))}
                    />
                  </FormItem>
                )}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                {(['nameEn', 'nameAr'] as const).map((name) => (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t(`bo.menu.fields.${name}`)}</FormLabel>
                        <FormControl>
                          <Input dir={name === 'nameAr' ? 'rtl' : 'ltr'} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>

              {v.kind === 'combo' && (
                <div className="space-y-2">
                  <div className="text-sm font-medium">{t('bo.menu.deals.components')}</div>
                  {components.fields.map((c, i) => {
                    const item = itemById.get(v.components?.[i]?.itemId ?? '')
                    return (
                      <div key={c.id} className="flex items-end gap-2">
                        <FormField
                          control={form.control}
                          name={`components.${i}.itemId`}
                          render={({ field }) => (
                            <FormItem className="flex-1">
                              <Combobox
                                value={field.value}
                                options={itemOptions}
                                onChange={(id) => {
                                  field.onChange(id)
                                  form.setValue(
                                    `components.${i}.sizeId`,
                                    itemById.get(id)?.sizes[0]?.id ?? null,
                                  )
                                }}
                                aria-label={t('bo.menu.deals.item')}
                              />
                            </FormItem>
                          )}
                        />
                        {item && item.sizes.length > 0 && (
                          <FormField
                            control={form.control}
                            name={`components.${i}.sizeId`}
                            render={({ field }) => (
                              <Select value={field.value ?? ''} onValueChange={field.onChange}>
                                <SelectTrigger
                                  className="w-28"
                                  aria-label={t('bo.menu.deals.size')}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {item.sizes.map((s) => (
                                    <SelectItem key={s.id} value={s.id}>
                                      {f.localized(s)}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          />
                        )}
                        <FormField
                          control={form.control}
                          name={`components.${i}.qty`}
                          render={({ field }) => (
                            <Input
                              type="number"
                              min={1}
                              className="num w-16"
                              aria-label={t('bo.recipes.qty')}
                              {...field}
                            />
                          )}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => components.remove(i)}
                          aria-label={t('common.remove')}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    )
                  })}
                  <FormField
                    control={form.control}
                    name="components"
                    render={() => <FormMessage />}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => components.append({ itemId: '', sizeId: null, qty: 1 })}
                  >
                    <Plus />
                    {t('bo.menu.deals.addComponent')}
                  </Button>
                  <FormField
                    control={form.control}
                    name="price"
                    render={({ field }) => (
                      <FormItem className="max-w-48">
                        <FormLabel>{t('bo.menu.deals.bundlePrice')}</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.5" className="num" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}

              {v.kind === 'bogo' && (
                <>
                  {itemPicker}
                  <div className="grid grid-cols-2 gap-3">
                    {(['buyQty', 'getQty'] as const).map((k) => (
                      <FormField
                        key={k}
                        control={form.control}
                        name={k}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{t(`bo.menu.deals.${k}`)}</FormLabel>
                            <FormControl>
                              <Input type="number" min={1} className="num" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    ))}
                  </div>
                </>
              )}

              {v.kind === 'happyHour' && (
                <>
                  <FormField
                    control={form.control}
                    name="discountPct"
                    render={({ field }) => (
                      <FormItem className="max-w-40">
                        <FormLabel>{t('bo.menu.deals.discountPct')}</FormLabel>
                        <FormControl>
                          <Input type="number" min={1} max={90} className="num" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="categoryIds"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('bo.menu.deals.categories')}</FormLabel>
                        <ToggleChips
                          value={field.value}
                          onChange={field.onChange}
                          options={(categories.data ?? []).map((c) => ({
                            value: c.id,
                            label: f.localized(c),
                          }))}
                        />
                      </FormItem>
                    )}
                  />
                  {itemPicker}
                  <FormField
                    control={form.control}
                    name="days"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('bo.menu.fields.days')}</FormLabel>
                        <ToggleChips
                          value={field.value}
                          onChange={(d) => field.onChange([...d].sort())}
                          options={[0, 1, 2, 3, 4, 5, 6].map((d) => ({
                            value: d,
                            label: t(`bo.days.${d}`),
                          }))}
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    {(['from', 'to'] as const).map((k) => (
                      <FormField
                        key={k}
                        control={form.control}
                        name={`window.${k}`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="flex items-center gap-1">
                              <Clock className="size-3.5" />
                              {t(`bo.common.${k}`)}
                            </FormLabel>
                            <FormControl>
                              <Input type="time" className="num" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    ))}
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                {(['startsOn', 'endsOn'] as const).map((k) => (
                  <FormField
                    key={k}
                    control={form.control}
                    name={k}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t(`bo.menu.deals.${k}`)}</FormLabel>
                        <FormControl>
                          <Input
                            type="date"
                            className="num"
                            value={field.value ?? ''}
                            onChange={(e) => field.onChange(e.target.value || null)}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>
              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between gap-4 space-y-0 rounded-lg border p-3">
                    <div>
                      <FormLabel>{t('bo.menu.deals.active')}</FormLabel>
                      <FormDescription>{t('bo.menu.deals.activeHint')}</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />

              <Card className="space-y-1 bg-muted/40 p-3 text-sm" aria-live="polite">
                <div className="font-medium">{t('bo.menu.deals.savingPreview')}</div>
                <div className="num flex justify-between text-muted-foreground">
                  <span>
                    {v.kind === 'happyHour'
                      ? t('bo.menu.deals.avgPrice')
                      : t('bo.menu.deals.regularPrice')}
                  </span>
                  <span>{f.money(preview.regular)}</span>
                </div>
                <div className="num flex justify-between font-semibold">
                  <span>{t('bo.menu.deals.customerSaves')}</span>
                  <span className={preview.saving > 0 ? 'text-success' : 'text-destructive'}>
                    {f.money(preview.saving)}
                    {preview.regular > 0 &&
                      ` (${f.pct((preview.saving / preview.regular) * 100, 0)})`}
                  </span>
                </div>
                {preview.saving <= 0 && v.kind === 'combo' && (v.components?.length ?? 0) > 0 && (
                  <p className="text-xs text-destructive">{t('bo.menu.deals.noSaving')}</p>
                )}
              </Card>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={save.isPending}>
                {t('common.save')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
