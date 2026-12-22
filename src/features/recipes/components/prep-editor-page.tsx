import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ChefHat, Save, Trash2, UtensilsCrossed } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import { STOCK_UNITS } from '@/features/inventory/schemas/inventory.schema'
import { Section } from '@/features/menu-management/components/item-form-sections'
import { usePermission } from '@/hooks/use-permission'
import { useDeletePrep, usePrep, useRecipeComponents, useSavePrep } from '../api/use-recipes'
import { costLines } from '../lib/component-cost'
import { type PrepDetail, prepFormSchema, type PrepFormValues } from '../schemas/recipe.schema'
import { CostPanel } from './cost-panel'
import { RecipeBuilder, StepsEditor } from './recipe-builder'

const routeApi = getRouteApi('/_app/recipes/preps/$prepId')

export function PrepEditorPage() {
  const { prepId } = routeApi.useParams()
  const isNew = prepId === 'new'
  const query = usePrep(isNew ? undefined : prepId)
  if (!isNew && query.isPending) return <Skeleton className="h-96 w-full" />
  if (!isNew && query.isError)
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return <PrepEditor key={prepId} detail={isNew ? null : (query.data ?? null)} />
}

function PrepEditor({ detail }: { detail: PrepDetail | null }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const canEdit = usePermission(['menu.recipes', 'menu.edit'], 'any')
  const components = useRecipeComponents()
  const save = useSavePrep()
  const remove = useDeletePrep()
  const prep = detail?.prep

  const defaults = useMemo<PrepFormValues>(
    () => ({
      nameEn: prep?.nameEn ?? '',
      nameAr: prep?.nameAr ?? '',
      yieldQty: prep?.yieldQty ?? 1000,
      yieldUnit: prep?.yieldUnit ?? 'g',
      shelfLifeHours: prep?.shelfLifeHours ?? 48,
      isActive: prep?.isActive ?? true,
      lines: prep?.lines.map((l) => ({ ...l })) ?? [],
      steps: (prep?.steps ?? []).map((text) => ({ text })),
    }),
    [prep],
  )
  const form = useForm<PrepFormValues>({
    resolver: zodResolver(prepFormSchema),
    defaultValues: defaults,
  })
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(defaults)
  }, [defaults]) // eslint-disable-line react-hooks/exhaustive-deps

  const lines = useWatch({ control: form.control, name: 'lines' })
  const yieldQty = Number(useWatch({ control: form.control, name: 'yieldQty' })) || 0
  const yieldUnit = useWatch({ control: form.control, name: 'yieldUnit' })
  const total = costLines(lines ?? [], components.data ?? []).total

  const submit = form.handleSubmit((values) =>
    save.mutate(
      {
        id: prep?.id ?? null,
        values: { ...values, steps: values.steps.filter((s) => s.text.trim()) },
      },
      {
        onSuccess: (saved) => {
          form.reset(values)
          if (!prep)
            void navigate({
              to: '/recipes/preps/$prepId',
              params: { prepId: saved.id },
              replace: true,
            })
        },
        onError: (e) => applyFieldErrors(e, form.setError),
      },
    ),
  )

  // Blank rows (no ingredient picked) are dropped; picked rows must have a quantity
  const onSubmit = (e: React.FormEvent) => {
    form.setValue(
      'lines',
      form.getValues('lines').filter((l) => l.refId),
    )
    return submit(e)
  }

  const title = prep ? f.localized(prep) : t('bo.preps.new')

  return (
    <Form {...form}>
      <form onSubmit={(e) => void onSubmit(e)} noValidate>
        <PageHeader
          title={title}
          description={
            prep
              ? t('bo.preps.unitCostLine', {
                  cost: f.unitCost(prep.unitCost, prep.yieldUnit),
                  batch: f.money(prep.batchCost),
                })
              : t('bo.preps.newDescription')
          }
          breadcrumbs={[
            { label: t('nav.recipes'), to: '/recipes' },
            { label: t('bo.recipes.tabs.preps'), to: '/recipes/preps' },
            { label: title },
          ]}
          actions={
            <>
              <Button type="button" variant="outline" asChild>
                <Link to="/recipes/preps">
                  <ArrowLeft className="rtl:rotate-180" />
                  {t('common.back')}
                </Link>
              </Button>
              {prep && (
                <Button
                  type="button"
                  variant="outline"
                  className="text-destructive"
                  disabled={!canEdit}
                  onClick={async () => {
                    const ok = await confirm({
                      title: t('bo.preps.deleteTitle', { name: f.localized(prep) }),
                      description:
                        detail.usedBy.length > 0
                          ? t('bo.preps.deleteBlocked', { count: detail.usedBy.length })
                          : t('bo.preps.deleteDescription'),
                      confirmLabel: t('common.delete'),
                      destructive: true,
                    })
                    if (ok)
                      remove.mutate(prep.id, {
                        onSuccess: () => void navigate({ to: '/recipes/preps' }),
                      })
                  }}
                >
                  <Trash2 />
                  {t('common.delete')}
                </Button>
              )}
              {canEdit && (
                <Button type="submit" loading={save.isPending}>
                  <Save />
                  {t('common.save')}
                </Button>
              )}
            </>
          }
        >
          {null}
        </PageHeader>

        <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
          <fieldset disabled={!canEdit} className="min-w-0 space-y-4">
            <Section title={t('bo.preps.basics')}>
              <div className="grid gap-4 sm:grid-cols-2">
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
                <div className="flex gap-2">
                  <FormField
                    control={form.control}
                    name="yieldQty"
                    render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormLabel>{t('bo.preps.yield')}</FormLabel>
                        <FormControl>
                          <Input type="number" className="num" {...field} />
                        </FormControl>
                        <FormDescription>{t('bo.preps.yieldHint')}</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="yieldUnit"
                    render={({ field }) => (
                      <FormItem className="w-28">
                        <FormLabel>{t('bo.common.unit')}</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {STOCK_UNITS.map((u) => (
                              <SelectItem key={u} value={u}>
                                {f.unit(u)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="shelfLifeHours"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.preps.shelfLife')}</FormLabel>
                      <FormControl>
                        <Input type="number" className="num" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="isActive"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center gap-3 space-y-0">
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                      <FormLabel>{t('common.active')}</FormLabel>
                    </FormItem>
                  )}
                />
              </div>
            </Section>
            <Section title={t('bo.recipes.bom')} description={t('bo.preps.bomHint')}>
              <Controller
                control={form.control}
                name="lines"
                render={({ field, fieldState }) => (
                  <>
                    <RecipeBuilder
                      lines={field.value}
                      onChange={field.onChange}
                      components={components.data ?? []}
                      excludePrepId={prep?.id}
                      readOnly={!canEdit}
                    />
                    {fieldState.invalid && (
                      <p className="text-xs font-medium text-destructive" role="alert">
                        {t(fieldState.error?.message || 'bo.recipes.fixLines')}
                      </p>
                    )}
                  </>
                )}
              />
            </Section>
            <Section title={t('bo.recipes.steps')}>
              <Controller
                control={form.control}
                name="steps"
                render={({ field }) => (
                  <StepsEditor
                    steps={field.value.map((s) => s.text)}
                    onChange={(steps) => field.onChange(steps.map((text) => ({ text })))}
                    readOnly={!canEdit}
                  />
                )}
              />
            </Section>
          </fieldset>

          <div className="space-y-3 xl:sticky xl:top-20 xl:self-start">
            <CostPanel foodCost={total} price={null} title={t('bo.preps.batchCost')} />
            <Card className="space-y-1 p-4 text-sm">
              <div className="text-xs text-muted-foreground">{t('bo.preps.columns.unitCost')}</div>
              <div className="num text-lg font-semibold">
                {yieldQty > 0 ? f.unitCost(total / yieldQty, yieldUnit) : '—'}
              </div>
            </Card>
            {detail && (
              <Card className="space-y-2 p-4">
                <div className="text-sm font-semibold">{t('bo.preps.usedBy')}</div>
                {detail.usedBy.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('bo.preps.notUsed')}</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {detail.usedBy.map((u) => (
                      <li key={`${u.kind}:${u.id}`} className="flex items-center gap-2">
                        {u.kind === 'prep' ? (
                          <ChefHat className="size-3.5 text-primary" />
                        ) : (
                          <UtensilsCrossed className="size-3.5 text-muted-foreground" />
                        )}
                        {u.kind === 'item' ? (
                          <Link
                            to="/menu-management/items/$itemId"
                            params={{ itemId: u.id }}
                            search={{ tab: 'recipe' }}
                            className="hover:underline"
                          >
                            {f.localized(u)}
                          </Link>
                        ) : (
                          <Link
                            to="/recipes/preps/$prepId"
                            params={{ prepId: u.id }}
                            className="hover:underline"
                          >
                            {f.localized(u)}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
          </div>
        </div>
      </form>
    </Form>
  )
}
