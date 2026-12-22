import { zodResolver } from '@hookform/resolvers/zod'
import { Clock, EyeOff, ImageOff, ListTree, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { SortableList } from '@/components/back-office/sortable-list'
import { ToggleChips } from '@/components/back-office/toggle-chips'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { ImageUpload } from '@/components/shared/image-upload'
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
import { useInventoryLookups } from '@/features/inventory/api/use-inventory'
import { usePermission } from '@/hooks/use-permission'
import {
  useAdminCategories,
  useDeleteCategory,
  useReorderCategories,
  useSaveCategory,
} from '../api/use-menu-admin'
import {
  type AdminCategory,
  categoryFormSchema,
  type CategoryFormValues,
} from '../schemas/menu-admin.schema'
import { MenuTabs } from './menu-tabs'

export function CategoriesPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const confirm = useConfirm()
  const query = useAdminCategories()
  const reorder = useReorderCategories()
  const remove = useDeleteCategory()
  const lookups = useInventoryLookups()
  const canEdit = usePermission('menu.edit')
  const [order, setOrder] = useState<AdminCategory[] | null>(null)
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null)
  const list = order ?? query.data ?? []
  const branchName = (id: string) => f.localized(lookups.data?.branches.find((b) => b.id === id))

  useEffect(() => setOrder(null), [query.data])

  return (
    <>
      <PageHeader
        title={t('nav.menu')}
        description={t('bo.menu.categories.description')}
        breadcrumbs={[
          { label: t('nav.menu'), to: '/menu-management' },
          { label: t('bo.menu.tabs.categories') },
        ]}
        actions={
          <Can permission="menu.create">
            <Button onClick={() => setEditing('new')}>
              <Plus />
              {t('bo.menu.categories.new')}
            </Button>
          </Can>
        }
      >
        <MenuTabs active="categories" />
      </PageHeader>

      {query.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={ListTree} title={t('bo.menu.categories.emptyTitle')} />
      ) : (
        <Card className="p-2">
          <p className="px-2 pb-2 pt-1 text-xs text-muted-foreground">
            {canEdit ? t('bo.menu.categories.reorderHint') : t('bo.menu.categories.orderHint')}
          </p>
          <SortableList
            items={list}
            getId={(c) => c.id}
            disabled={!canEdit}
            className="space-y-1.5"
            onReorder={(next) => {
              setOrder(next)
              reorder.mutate(next.map((c) => c.id))
            }}
            renderItem={(c, i, handle) => (
              <div className="flex items-center gap-3 rounded-lg border bg-card p-2 pe-3">
                {handle}
                <span className="num w-6 text-center text-xs text-muted-foreground">{i + 1}</span>
                {c.image ? (
                  <img src={c.image.src} alt="" className="size-11 rounded-md object-cover" />
                ) : (
                  <div className="grid size-11 place-items-center rounded-md bg-muted text-muted-foreground/60">
                    <ImageOff className="size-4" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{c.nameEn}</span>
                    <span className="text-muted-foreground" dir="rtl">
                      {c.nameAr}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{t('bo.menu.categories.itemsCount', { count: c.itemsCount })}</span>
                    {c.availability && (
                      <span className="num inline-flex items-center gap-1">
                        <Clock className="size-3" />
                        {c.availability.from}–{c.availability.to}
                      </span>
                    )}
                    {c.branchIds.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3" />
                        {c.branchIds.map(branchName).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
                {!c.isVisible && (
                  <Badge variant="muted">
                    <EyeOff />
                    {t('bo.menu.availability.hidden')}
                  </Badge>
                )}
                <Can permission="menu.edit">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setEditing(c)}
                    aria-label={t('bo.menu.categories.editNamed', { name: f.localized(c) })}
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
                        title: t('bo.menu.categories.deleteTitle', { name: f.localized(c) }),
                        description:
                          c.itemsCount > 0
                            ? t('bo.menu.categories.deleteBlocked', { count: c.itemsCount })
                            : t('bo.menu.categories.deleteDescription'),
                        confirmLabel: t('common.delete'),
                        destructive: true,
                      })
                      if (ok) remove.mutate(c.id)
                    }}
                    aria-label={t('bo.menu.categories.deleteNamed', { name: f.localized(c) })}
                  >
                    <Trash2 />
                  </Button>
                </Can>
              </div>
            )}
          />
        </Card>
      )}

      <CategorySheet
        category={editing === 'new' ? null : editing}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        branches={(lookups.data?.branches ?? []).map((b) => ({
          value: b.id,
          label: f.localized(b),
        }))}
      />
    </>
  )
}

function CategorySheet({
  category,
  open,
  onOpenChange,
  branches,
}: {
  category: AdminCategory | null
  open: boolean
  onOpenChange: (open: boolean) => void
  branches: { value: string; label: string }[]
}) {
  const { t } = useTranslation()
  const save = useSaveCategory()
  const form = useForm<CategoryFormValues>({ resolver: zodResolver(categoryFormSchema) })
  const timed = useWatch({ control: form.control, name: 'timed' })

  useEffect(() => {
    if (!open) return
    form.reset({
      nameEn: category?.nameEn ?? '',
      nameAr: category?.nameAr ?? '',
      isVisible: category?.isVisible ?? true,
      branchIds: category?.branchIds ?? [],
      timed: Boolean(category?.availability),
      availability: category?.availability ?? { from: '07:00', to: '11:30' },
      image: category?.image?.src ?? null,
    })
  }, [open, category]) // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(
      { id: category?.id ?? null, values },
      {
        onSuccess: () => onOpenChange(false),
        onError: (e) => applyFieldErrors(e, form.setError),
      },
    ),
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col">
            <SheetHeader>
              <SheetTitle>
                {category ? t('bo.menu.categories.edit') : t('bo.menu.categories.new')}
              </SheetTitle>
              <SheetDescription>{t('bo.menu.categories.formDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <FormField
                control={form.control}
                name="image"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.menu.fields.image')}</FormLabel>
                    <ImageUpload value={field.value} onChange={field.onChange} maxSize={640} />
                  </FormItem>
                )}
              />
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
              <FormField
                control={form.control}
                name="isVisible"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between gap-4 space-y-0 rounded-lg border p-3">
                    <div>
                      <FormLabel>{t('bo.menu.fields.isVisible')}</FormLabel>
                      <FormDescription>{t('bo.menu.categories.visibleHint')}</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="timed"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between gap-4 space-y-0 rounded-lg border p-3">
                    <div>
                      <FormLabel>{t('bo.menu.fields.timed')}</FormLabel>
                      <FormDescription>{t('bo.menu.categories.timedHint')}</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />
              {timed && (
                <div className="grid grid-cols-2 gap-3">
                  {(['from', 'to'] as const).map((k) => (
                    <FormField
                      key={k}
                      control={form.control}
                      name={`availability.${k}`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t(`bo.common.${k}`)}</FormLabel>
                          <FormControl>
                            <Input type="time" className="num" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ))}
                </div>
              )}
              <FormField
                control={form.control}
                name="branchIds"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.menu.fields.branches')}</FormLabel>
                    <ToggleChips value={field.value} onChange={field.onChange} options={branches} />
                    <FormDescription>{t('bo.menu.editor.branchesHint')}</FormDescription>
                  </FormItem>
                )}
              />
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
