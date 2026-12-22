import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Save } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import { useBoSettings } from '@/features/recipes/api/use-recipes'
import { usePermissions } from '@/hooks/use-permission'
import { useAdminItem, useSaveItem } from '../api/use-menu-admin'
import {
  type AdminMenuItem,
  type ItemDetail,
  itemFormSchema,
  type ItemFormValues,
} from '../schemas/menu-admin.schema'
import { CostPct } from './item-badges'
import {
  AvailabilitySection,
  GeneralSection,
  ModifiersSection,
  PricingSection,
} from './item-form-sections'
import { ItemHistory } from './item-history'
import { ItemPreview } from './item-preview'
import { ItemRecipeTab } from './item-recipe-tab'

const routeApi = getRouteApi('/_app/menu-management/items/$itemId')
const TABS = ['general', 'pricing', 'modifiers', 'recipe', 'availability', 'history'] as const
type Tab = (typeof TABS)[number]

const ZERO = { dineIn: 0, takeaway: 0, delivery: 0, aggregator: 0 }

function toFormValues(item: AdminMenuItem | undefined): ItemFormValues {
  if (!item)
    return {
      nameEn: '',
      nameAr: '',
      descriptionEn: '',
      descriptionAr: '',
      images: [],
      categoryId: '',
      tags: [],
      allergens: [],
      calories: 0,
      prepMinutes: 10,
      station: 'grill',
      code: '',
      barcode: '',
      prices: { ...ZERO },
      sizes: [],
      modifierLinks: [],
      isVisible: true,
      isAvailable: true,
      branchIds: [],
      days: [0, 1, 2, 3, 4, 5, 6],
      timed: false,
      availability: { from: '11:00', to: '23:00' },
      soldOutUntil: null,
    }
  const { admin } = item
  return {
    nameEn: item.nameEn,
    nameAr: item.nameAr,
    descriptionEn: item.descriptionEn,
    descriptionAr: item.descriptionAr,
    images: item.images.map((i) => i.src),
    categoryId: item.categoryId,
    tags: item.tags,
    allergens: item.allergens,
    calories: item.calories,
    prepMinutes: item.prepMinutes,
    station: item.station,
    code: item.code,
    barcode: admin.barcode,
    prices: { ...admin.channelPrices },
    sizes: item.sizes.map((s) => ({
      id: s.id,
      nameEn: s.nameEn,
      nameAr: s.nameAr,
      calories: s.calories,
      prices: admin.sizePrices[s.id] ?? {
        dineIn: s.price,
        takeaway: s.price,
        delivery: s.deliveryPrice,
        aggregator: s.deliveryPrice,
      },
    })),
    modifierLinks: admin.modifierLinks.map((l) => ({ ...l })),
    isVisible: admin.isVisible,
    isAvailable: item.isAvailable,
    branchIds: admin.branchIds,
    days: admin.days,
    timed: Boolean(item.availability),
    availability: item.availability ?? { from: '11:00', to: '23:00' },
    soldOutUntil: admin.soldOutUntil,
  }
}

export function ItemEditorPage() {
  const { itemId } = routeApi.useParams()
  const isNew = itemId === 'new'
  const query = useAdminItem(isNew ? undefined : itemId)

  if (!isNew && query.isPending)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-1/2" />
        <Skeleton className="h-10 w-full" />
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Skeleton className="h-96" />
          <Skeleton className="h-80" />
        </div>
      </div>
    )
  if (!isNew && query.isError)
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />

  return <ItemEditor key={itemId} detail={isNew ? null : (query.data ?? null)} />
}

function ItemEditor({ detail }: { detail: ItemDetail | null }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const can = usePermissions()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const search = routeApi.useSearch()
  const nav = routeApi.useNavigate()
  const save = useSaveItem()
  const threshold = useBoSettings().data?.costThresholdPct ?? 35
  const item = detail?.item
  const isNew = !item
  const canEdit = isNew ? can('menu.create') : can('menu.edit')
  const canChangePrice = isNew || can('menu.changePrice')

  const defaults = useMemo(() => toFormValues(item), [item])
  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: defaults,
  })
  const values = useWatch({ control: form.control }) as ItemFormValues
  const { isDirty } = form.formState

  // Refresh the form after a save (server-normalised values)
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(defaults)
  }, [defaults]) // eslint-disable-line react-hooks/exhaustive-deps

  const tab: Tab = TABS.includes(search.tab as Tab) ? (search.tab as Tab) : 'general'
  const setTab = (next: string) => void nav({ search: { tab: next }, replace: true })

  const back = async () => {
    if (isDirty) {
      const ok = await confirm({
        title: t('common.discardTitle'),
        description: t('common.discardDescription'),
        confirmLabel: t('common.discard'),
        destructive: true,
      })
      if (!ok) return
    }
    void navigate({ to: '/menu-management' })
  }

  const onSubmit = form.handleSubmit(
    (v) =>
      save.mutate(
        { id: item?.id ?? null, payload: v },
        {
          onSuccess: (saved) => {
            form.reset(v)
            if (isNew)
              void navigate({
                to: '/menu-management/items/$itemId',
                params: { itemId: saved.id },
                search: { tab: 'recipe' },
                replace: true,
              })
          },
          onError: (error) => applyFieldErrors(error, form.setError),
        },
      ),
    (errors) => {
      // Jump to the first tab with an error
      const first = Object.keys(errors)[0] ?? ''
      const where: Record<string, Tab> = {
        prices: 'pricing',
        sizes: 'pricing',
        modifierLinks: 'modifiers',
        days: 'availability',
        availability: 'availability',
        branchIds: 'availability',
      }
      setTab(where[first] ?? 'general')
    },
  )

  const title = isNew ? t('bo.menu.newItem') : f.localized(item)

  return (
    <Form {...form}>
      <form onSubmit={(e) => void onSubmit(e)} noValidate>
        <PageHeader
          title={title || t('bo.menu.newItem')}
          description={
            item ? (
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="num">#{item.code}</span>
                <span>
                  {t('bo.menu.fields.foodCost')}:{' '}
                  <span className="num">{f.money(item.foodCost)}</span>
                </span>
                <span>
                  {t('bo.menu.fields.costPct')}:{' '}
                  <CostPct value={item.costPct} threshold={threshold} />
                </span>
              </span>
            ) : (
              t('bo.menu.editor.newDescription')
            )
          }
          breadcrumbs={[
            { label: t('nav.menu'), to: '/menu-management' },
            { label: title || t('bo.menu.newItem') },
          ]}
          actions={
            <>
              <Button type="button" variant="outline" onClick={() => void back()}>
                <ArrowLeft className="rtl:rotate-180" />
                {t('common.back')}
              </Button>
              {canEdit && tab !== 'recipe' && tab !== 'history' && (
                <Button type="submit" loading={save.isPending} disabled={!isNew && !isDirty}>
                  <Save />
                  {isNew ? t('bo.menu.editor.create') : t('common.saveChanges')}
                </Button>
              )}
            </>
          }
        />

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-4 flex-wrap">
            {TABS.map((k) => (
              <TabsTrigger
                key={k}
                value={k}
                disabled={isNew && (k === 'recipe' || k === 'history')}
              >
                {t(`bo.menu.editor.tabs.${k}`)}
              </TabsTrigger>
            ))}
          </TabsList>

          <div
            className={
              tab === 'recipe' || tab === 'history' ? '' : 'grid gap-4 lg:grid-cols-[1fr_320px]'
            }
          >
            <fieldset disabled={!canEdit} className="min-w-0">
              <TabsContent value="general" className="mt-0">
                <GeneralSection />
              </TabsContent>
              <TabsContent value="pricing" className="mt-0">
                <PricingSection canChangePrice={canChangePrice} />
              </TabsContent>
              <TabsContent value="modifiers" className="mt-0">
                <ModifiersSection />
              </TabsContent>
              <TabsContent value="availability" className="mt-0">
                <AvailabilitySection />
              </TabsContent>
            </fieldset>
            {detail && (
              <>
                <TabsContent value="recipe" className="mt-0">
                  <ItemRecipeTab detail={detail} />
                </TabsContent>
                <TabsContent value="history" className="mt-0">
                  <ItemHistory itemId={detail.item.id} />
                </TabsContent>
              </>
            )}
            {tab !== 'recipe' && tab !== 'history' && (
              <aside className="lg:sticky lg:top-20 lg:self-start">
                <ItemPreview values={values} />
              </aside>
            )}
          </div>
        </Tabs>
      </form>
    </Form>
  )
}
