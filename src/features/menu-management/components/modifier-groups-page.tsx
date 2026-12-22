import { zodResolver } from '@hookform/resolvers/zod'
import { Pencil, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { type ComboOption, Combobox } from '@/components/back-office/combobox'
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
import { canConvert, convertQty } from '@/features/inventory/lib/units'
import type { MeasureUnit } from '@/features/inventory/schemas/inventory.schema'
import { useRecipeComponents } from '@/features/recipes/api/use-recipes'
import { costLines, lineUnits, newLineId } from '@/features/recipes/lib/component-cost'
import type { RecipeComponent, RecipeLine } from '@/features/recipes/schemas/recipe.schema'
import {
  useDeleteModifierGroup,
  useModifierGroups,
  useSaveModifierGroup,
} from '../api/use-menu-admin'
import {
  modifierGroupFormSchema,
  type ModifierGroupFormValues,
  type ModifierGroupRow,
} from '../schemas/menu-admin.schema'
import { MenuTabs } from './menu-tabs'

export function ModifierGroupsPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const confirm = useConfirm()
  const query = useModifierGroups()
  const remove = useDeleteModifierGroup()
  const components = useRecipeComponents()
  const [editing, setEditing] = useState<ModifierGroupRow | 'new' | null>(null)
  const [q, setQ] = useState('')
  const rows = (query.data ?? []).filter((g) =>
    `${g.nameEn} ${g.nameAr} ${g.key}`.toLowerCase().includes(q.trim().toLowerCase()),
  )

  return (
    <>
      <PageHeader
        title={t('nav.menu')}
        description={t('bo.menu.modifiers.description')}
        breadcrumbs={[
          { label: t('nav.menu'), to: '/menu-management' },
          { label: t('bo.menu.tabs.modifiers') },
        ]}
        actions={
          <Can permission="menu.create">
            <Button onClick={() => setEditing('new')}>
              <Plus />
              {t('bo.menu.modifiers.new')}
            </Button>
          </Can>
        }
      >
        <MenuTabs active="modifiers" />
      </PageHeader>

      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('bo.menu.modifiers.search')}
        aria-label={t('bo.menu.modifiers.search')}
        className="mb-4 max-w-sm"
      />

      {query.isPending ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={SlidersHorizontal} title={t('bo.menu.modifiers.emptyTitle')} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((g) => (
            <Card key={g.id} className="flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold">{f.localized(g)}</div>
                  <div className="text-xs text-muted-foreground">
                    <span className="num">{g.key}</span> ·{' '}
                    {g.min > 0
                      ? t('bo.menu.modifiers.requiredRange', { min: g.min, max: g.max })
                      : t('bo.menu.modifiers.optionalRange', { max: g.max })}
                  </div>
                </div>
                <div className="flex shrink-0">
                  <Can permission="menu.edit">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setEditing(g)}
                      aria-label={t('bo.menu.modifiers.editNamed', { name: f.localized(g) })}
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
                          title: t('bo.menu.modifiers.deleteTitle', { name: f.localized(g) }),
                          description:
                            g.usedBy.length > 0
                              ? t('bo.menu.modifiers.deleteBlocked', { count: g.usedBy.length })
                              : t('bo.menu.modifiers.deleteDescription'),
                          confirmLabel: t('common.delete'),
                          destructive: true,
                        })
                        if (ok) remove.mutate(g.id)
                      }}
                      aria-label={t('bo.menu.modifiers.deleteNamed', { name: f.localized(g) })}
                    >
                      <Trash2 />
                    </Button>
                  </Can>
                </div>
              </div>
              <ul className="space-y-1 text-sm">
                {g.options.slice(0, 5).map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {f.localized(o)}
                      {o.ingredients.length > 0 && (
                        <span className="ms-1 text-xs text-muted-foreground">
                          · {t('bo.menu.modifiers.usesStock', { count: o.ingredients.length })}
                        </span>
                      )}
                    </span>
                    <span className="num shrink-0 text-muted-foreground">
                      {o.price ? `+${f.money(o.price)}` : t('bo.menu.modifiers.free')}
                    </span>
                  </li>
                ))}
                {g.options.length > 5 && (
                  <li className="text-xs text-muted-foreground">
                    {t('bo.menu.modifiers.more', { count: g.options.length - 5 })}
                  </li>
                )}
              </ul>
              <div className="mt-auto flex flex-wrap gap-1 border-t pt-2">
                {g.usedBy.length === 0 ? (
                  <span className="text-xs text-muted-foreground">
                    {t('bo.menu.modifiers.unused')}
                  </span>
                ) : (
                  <>
                    {g.usedBy.slice(0, 3).map((i) => (
                      <Badge key={i.id} variant="outline">
                        {f.localized(i)}
                      </Badge>
                    ))}
                    {g.usedBy.length > 3 && <Badge variant="muted">+{g.usedBy.length - 3}</Badge>}
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ModifierGroupSheet
        group={editing === 'new' ? null : editing}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        components={components.data ?? []}
      />
    </>
  )
}

let optionSeq = 0
const newOptionId = () => `opt-${Date.now().toString(36)}${(optionSeq++).toString(36)}`

function ModifierGroupSheet({
  group,
  open,
  onOpenChange,
  components,
}: {
  group: ModifierGroupRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
  components: RecipeComponent[]
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const save = useSaveModifierGroup()
  const form = useForm<ModifierGroupFormValues>({ resolver: zodResolver(modifierGroupFormSchema) })
  const options = useFieldArray({ control: form.control, name: 'options' })
  const watched = useWatch({ control: form.control, name: 'options' })

  useEffect(() => {
    if (!open) return
    form.reset(
      group
        ? {
            key: group.key,
            nameEn: group.nameEn,
            nameAr: group.nameAr,
            min: group.min,
            max: group.max,
            options: group.options.map((o) => ({
              ...o,
              ingredients: o.ingredients.map((l) => ({ ...l })),
            })),
          }
        : { key: '', nameEn: '', nameAr: '', min: 0, max: 1, options: [] },
    )
  }, [open, group]) // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(
      { id: group?.id ?? null, values },
      { onSuccess: () => onOpenChange(false), onError: (e) => applyFieldErrors(e, form.setError) },
    ),
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-2xl">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col">
            <SheetHeader>
              <SheetTitle>
                {group ? t('bo.menu.modifiers.edit') : t('bo.menu.modifiers.new')}
              </SheetTitle>
              <SheetDescription>
                {group?.usedBy.length
                  ? t('bo.menu.modifiers.sharedHint', { count: group.usedBy.length })
                  : t('bo.menu.modifiers.formDescription')}
              </SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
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
              <div className="grid grid-cols-3 gap-3">
                <FormField
                  control={form.control}
                  name="key"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.menu.modifiers.key')}</FormLabel>
                      <FormControl>
                        <Input dir="ltr" className="num" disabled={Boolean(group)} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {(['min', 'max'] as const).map((k) => (
                  <FormField
                    key={k}
                    control={form.control}
                    name={k}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t(`bo.menu.modifiers.${k}`)}</FormLabel>
                        <FormControl>
                          <Input type="number" className="num" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>

              <div className="space-y-2">
                <div className="text-sm font-medium">{t('bo.menu.modifiers.options')}</div>
                {options.fields.map((o, i) => (
                  <div key={o.id} className="space-y-3 rounded-lg border p-3">
                    <div className="grid grid-cols-[1fr_1fr_6rem_5rem_auto] items-end gap-2">
                      {(['nameEn', 'nameAr'] as const).map((name) => (
                        <FormField
                          key={name}
                          control={form.control}
                          name={`options.${i}.${name}`}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">
                                {t(`bo.menu.fields.${name}`)}
                              </FormLabel>
                              <FormControl>
                                <Input
                                  dir={name === 'nameAr' ? 'rtl' : 'ltr'}
                                  className="h-8"
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      ))}
                      <FormField
                        control={form.control}
                        name={`options.${i}.price`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">{t('bo.menu.fields.price')}</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                step="0.5"
                                className="num h-8 text-end"
                                {...field}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`options.${i}.calories`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">
                              {t('bo.menu.fields.calories')}
                            </FormLabel>
                            <FormControl>
                              <Input type="number" className="num h-8 text-end" {...field} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => options.remove(i)}
                        aria-label={t('bo.menu.modifiers.removeOption')}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <FormField
                      control={form.control}
                      name={`options.${i}.isAvailable`}
                      render={({ field }) => (
                        <label className="flex items-center gap-2 text-xs">
                          <Switch checked={field.value} onCheckedChange={field.onChange} />
                          {t('bo.menu.fields.isAvailable')}
                        </label>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`options.${i}.ingredients`}
                      render={({ field }) => (
                        <OptionIngredients
                          lines={field.value}
                          onChange={field.onChange}
                          components={components}
                        />
                      )}
                    />
                    {watched?.[i] && (
                      <p className="num text-end text-xs text-muted-foreground">
                        {t('bo.menu.modifiers.optionCost', {
                          cost: f.money(costLines(watched[i]!.ingredients ?? [], components).total),
                        })}
                      </p>
                    )}
                  </div>
                ))}
                <FormField control={form.control} name="options" render={() => <FormMessage />} />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    options.append({
                      id: newOptionId(),
                      nameEn: '',
                      nameAr: '',
                      price: 0,
                      calories: 0,
                      isAvailable: true,
                      ingredients: [],
                    })
                  }
                >
                  <Plus />
                  {t('bo.menu.modifiers.addOption')}
                </Button>
              </div>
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

/** Stock an option consumes when chosen (compact rows: component · qty · unit). */
function OptionIngredients({
  lines,
  onChange,
  components,
}: {
  lines: RecipeLine[]
  onChange: (lines: RecipeLine[]) => void
  components: RecipeComponent[]
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const byKey = useMemo(
    () => new Map(components.map((c) => [`${c.kind}:${c.id}`, c])),
    [components],
  )
  const options = useMemo<ComboOption[]>(
    () =>
      components.map((c) => ({
        value: `${c.kind}:${c.id}`,
        label: f.localized(c),
        group: c.kind === 'prep' ? t('bo.recipes.subRecipes') : t('bo.recipes.ingredients'),
        keywords: [c.nameEn, c.nameAr],
      })),
    [components, f, t],
  )
  const update = (i: number, patch: Partial<RecipeLine>) =>
    onChange(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)))

  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-muted-foreground">
        {t('bo.menu.modifiers.linkedStock')}
      </div>
      {lines.map((line, i) => {
        const c = byKey.get(`${line.kind}:${line.refId}`)
        return (
          <div key={line.id} className="flex items-center gap-2">
            <Combobox
              className="h-8 flex-1"
              value={`${line.kind}:${line.refId}`}
              options={options}
              aria-label={t('bo.recipes.component')}
              aria-invalid={!line.refId || undefined}
              onChange={(key) => {
                const next = byKey.get(key)
                if (next)
                  update(i, {
                    kind: next.kind,
                    refId: next.id,
                    unit: canConvert(line.unit, next.unit) ? line.unit : next.unit,
                  })
              }}
            />
            <Input
              type="number"
              min={0}
              step="any"
              value={line.qty || ''}
              onChange={(e) => update(i, { qty: Number(e.target.value) })}
              className="num h-8 w-20 text-end"
              aria-label={t('bo.recipes.qty')}
              aria-invalid={line.qty <= 0}
            />
            <Select
              value={line.unit}
              onValueChange={(u) =>
                update(i, {
                  unit: u as MeasureUnit,
                  qty: canConvert(line.unit, u as MeasureUnit)
                    ? convertQty(line.qty, line.unit, u as MeasureUnit)
                    : line.qty,
                })
              }
            >
              <SelectTrigger className="h-8 w-20" aria-label={t('bo.recipes.unit')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {lineUnits(c).map((u) => (
                  <SelectItem key={u} value={u}>
                    {f.unit(u)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onChange(lines.filter((_, k) => k !== i))}
              aria-label={t('bo.recipes.removeLine', { index: i + 1 })}
            >
              <X />
            </Button>
          </div>
        )
      })}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 text-xs"
        onClick={() =>
          onChange([
            ...lines,
            {
              id: newLineId(),
              kind: 'ingredient',
              refId: '',
              qty: 0,
              unit: 'g',
              wastagePct: 0,
              note: '',
            },
          ])
        }
      >
        <Plus />
        {t('bo.menu.modifiers.addStock')}
      </Button>
    </div>
  )
}
