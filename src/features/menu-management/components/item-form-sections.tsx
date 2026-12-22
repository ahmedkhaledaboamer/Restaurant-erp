import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { type ReactNode, useMemo } from 'react'
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Combobox } from '@/components/back-office/combobox'
import { ToggleChips } from '@/components/back-office/toggle-chips'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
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
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ALLERGENS, DIETARY_TAGS } from '@/features/customer-menu/schemas/menu.schema'
import { useInventoryLookups } from '@/features/inventory/api/use-inventory'
import { STATIONS } from '@/features/orders/schemas/order.schema'
import { cn } from '@/lib/utils'
import { useAdminCategories, useModifierGroups } from '../api/use-menu-admin'
import { CHANNELS, type ItemFormValues } from '../schemas/menu-admin.schema'
import { ItemImagesField } from './item-images-field'

export function Section({
  title,
  description,
  children,
  className,
}: {
  title: string
  description?: string
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={cn('space-y-4 p-5', className)}>
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </Card>
  )
}

function TextField({
  name,
  label,
  dir,
  type = 'text',
  multiline,
  description,
  className,
}: {
  name:
    | 'nameEn'
    | 'nameAr'
    | 'descriptionEn'
    | 'descriptionAr'
    | 'code'
    | 'barcode'
    | 'calories'
    | 'prepMinutes'
  label: string
  dir?: 'ltr' | 'rtl'
  type?: string
  multiline?: boolean
  description?: string
  className?: string
}) {
  const { control } = useFormContext<ItemFormValues>()
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            {multiline ? (
              <Textarea dir={dir} rows={3} {...field} value={String(field.value ?? '')} />
            ) : (
              <Input
                dir={dir}
                type={type}
                inputMode={type === 'number' ? 'numeric' : undefined}
                className={cn(type === 'number' && 'num')}
                {...field}
                value={String(field.value ?? '')}
              />
            )}
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

/* ─── General ─── */

export function GeneralSection() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const { control } = useFormContext<ItemFormValues>()
  const categories = useAdminCategories()

  return (
    <div className="space-y-4">
      <Section title={t('bo.menu.editor.names')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="nameEn" label={t('bo.menu.fields.nameEn')} dir="ltr" />
          <TextField name="nameAr" label={t('bo.menu.fields.nameAr')} dir="rtl" />
          <TextField
            name="descriptionEn"
            label={t('bo.menu.fields.descriptionEn')}
            dir="ltr"
            multiline
          />
          <TextField
            name="descriptionAr"
            label={t('bo.menu.fields.descriptionAr')}
            dir="rtl"
            multiline
          />
        </div>
      </Section>

      <Section title={t('bo.menu.editor.images')}>
        <FormField
          control={control}
          name="images"
          render={({ field }) => <ItemImagesField value={field.value} onChange={field.onChange} />}
        />
      </Section>

      <Section title={t('bo.menu.editor.details')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={control}
            name="categoryId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('bo.menu.fields.category')}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder={t('bo.common.select')} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {(categories.data ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {f.localized(c)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="station"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('bo.menu.fields.station')}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {STATIONS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(`ops.station.${s}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormDescription>{t('bo.menu.editor.stationHint')}</FormDescription>
              </FormItem>
            )}
          />
          <TextField
            name="code"
            label={t('bo.menu.fields.code')}
            dir="ltr"
            description={t('bo.menu.editor.codeHint')}
          />
          <TextField name="barcode" label={t('bo.menu.fields.barcode')} dir="ltr" />
          <TextField name="calories" label={t('bo.menu.fields.calories')} type="number" />
          <TextField name="prepMinutes" label={t('bo.menu.fields.prepMinutes')} type="number" />
        </div>
        <FormField
          control={control}
          name="tags"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('bo.menu.fields.tags')}</FormLabel>
              <ToggleChips
                aria-label={t('bo.menu.fields.tags')}
                value={field.value}
                onChange={field.onChange}
                options={DIETARY_TAGS.map((tag) => ({ value: tag, label: t(`shop.tags.${tag}`) }))}
              />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="allergens"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('bo.menu.fields.allergens')}</FormLabel>
              <ToggleChips
                aria-label={t('bo.menu.fields.allergens')}
                value={field.value}
                onChange={field.onChange}
                options={ALLERGENS.map((a) => ({ value: a, label: t(`shop.allergens.${a}`) }))}
              />
            </FormItem>
          )}
        />
      </Section>
    </div>
  )
}

/* ─── Pricing ─── */

function PriceInputs({
  prefix,
  disabled,
}: {
  prefix: 'prices' | `sizes.${number}.prices`
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const { control } = useFormContext<ItemFormValues>()
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {CHANNELS.map((c) => (
        <FormField
          key={c}
          control={control}
          name={`${prefix}.${c}` as `prices.${typeof c}`}
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-xs">{t(`bo.channels.${c}`)}</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min={0}
                  disabled={disabled}
                  className="num text-end"
                  leading={<span className="text-[11px]">{t('common.currency')}</span>}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      ))}
    </div>
  )
}

export function PricingSection({ canChangePrice }: { canChangePrice: boolean }) {
  const { t } = useTranslation()
  const { control } = useFormContext<ItemFormValues>()
  const sizes = useFieldArray({ control, name: 'sizes' })
  const prices = useWatch({ control, name: 'prices' })

  return (
    <div className="space-y-4">
      {!canChangePrice && (
        <p className="rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning">
          {t('bo.menu.editor.noPricePermission')}
        </p>
      )}
      <Section
        title={t('bo.menu.editor.channelPrices')}
        description={
          sizes.fields.length ? t('bo.menu.editor.sizesOverride') : t('bo.menu.editor.pricesHint')
        }
      >
        <PriceInputs prefix="prices" disabled={!canChangePrice || sizes.fields.length > 0} />
      </Section>
      <Section title={t('bo.menu.editor.sizes')} description={t('bo.menu.editor.sizesHint')}>
        {sizes.fields.map((size, i) => (
          <div key={size.id} className="space-y-3 rounded-lg border p-3">
            <div className="flex items-start gap-3">
              <div className="grid flex-1 gap-3 sm:grid-cols-3">
                <FormField
                  control={control}
                  name={`sizes.${i}.nameEn`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">{t('bo.menu.fields.nameEn')}</FormLabel>
                      <FormControl>
                        <Input dir="ltr" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={control}
                  name={`sizes.${i}.nameAr`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">{t('bo.menu.fields.nameAr')}</FormLabel>
                      <FormControl>
                        <Input dir="rtl" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={control}
                  name={`sizes.${i}.calories`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">{t('bo.menu.fields.calories')}</FormLabel>
                      <FormControl>
                        <Input type="number" className="num" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="mt-6"
                disabled={!canChangePrice}
                onClick={() => sizes.remove(i)}
                aria-label={t('bo.menu.editor.removeSize')}
              >
                <Trash2 />
              </Button>
            </div>
            <PriceInputs prefix={`sizes.${i}.prices`} disabled={!canChangePrice} />
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canChangePrice}
          onClick={() =>
            sizes.append({
              id: '',
              nameEn: '',
              nameAr: '',
              calories: 0,
              prices: { ...prices },
            })
          }
        >
          <Plus />
          {t('bo.menu.editor.addSize')}
        </Button>
      </Section>
    </div>
  )
}

/* ─── Modifiers ─── */

export function ModifiersSection() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const { control } = useFormContext<ItemFormValues>()
  const links = useFieldArray({ control, name: 'modifierLinks' })
  const groups = useModifierGroups()
  const watched = useWatch({ control, name: 'modifierLinks' })
  const byId = useMemo(() => new Map((groups.data ?? []).map((g) => [g.id, g])), [groups.data])
  const options = (groups.data ?? []).map((g) => ({
    value: g.id,
    label: f.localized(g),
    hint: t('bo.menu.modifiers.optionsCount', { count: g.options.length }),
  }))

  return (
    <Section title={t('bo.menu.editor.modifiers')} description={t('bo.menu.editor.modifiersHint')}>
      {links.fields.length === 0 && (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          {t('bo.menu.editor.noModifiers')}
        </p>
      )}
      {links.fields.map((link, i) => {
        const group = byId.get(watched?.[i]?.groupId ?? '')
        return (
          <div key={link.id} className="flex flex-wrap items-start gap-3 rounded-lg border p-3">
            <div className="flex flex-col gap-1 pt-6">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-6"
                disabled={i === 0}
                onClick={() => links.move(i, i - 1)}
                aria-label={t('bo.common.moveUp')}
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-6"
                disabled={i === links.fields.length - 1}
                onClick={() => links.move(i, i + 1)}
                aria-label={t('bo.common.moveDown')}
              >
                <ArrowDown />
              </Button>
            </div>
            <div className="min-w-56 flex-1 space-y-2">
              <FormField
                control={control}
                name={`modifierLinks.${i}.groupId`}
                render={({ field, fieldState }) => (
                  <FormItem>
                    <FormLabel className="text-xs">{t('bo.menu.modifiers.group')}</FormLabel>
                    <Combobox
                      value={field.value}
                      onChange={(id) => {
                        field.onChange(id)
                        const g = byId.get(id)
                        if (g) {
                          links.update(i, { groupId: id, min: g.min, max: g.max })
                        }
                      }}
                      options={options}
                      aria-invalid={Boolean(fieldState.error)}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
              {group && (
                <p className="text-xs text-muted-foreground">
                  {group.options
                    .map((o) => `${f.localized(o)}${o.price ? ` (+${f.money(o.price)})` : ''}`)
                    .join(' · ')}
                </p>
              )}
            </div>
            {(['min', 'max'] as const).map((k) => (
              <FormField
                key={k}
                control={control}
                name={`modifierLinks.${i}.${k}`}
                render={({ field }) => (
                  <FormItem className="w-20">
                    <FormLabel className="text-xs">{t(`bo.menu.modifiers.${k}`)}</FormLabel>
                    <FormControl>
                      <Input type="number" min={k === 'min' ? 0 : 1} className="num" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
            ))}
            <div className="pt-6">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => links.remove(i)}
                aria-label={t('bo.menu.editor.removeModifier')}
              >
                <Trash2 />
              </Button>
            </div>
            {watched?.[i] && Number(watched[i]!.min) > 0 && (
              <span className="basis-full text-xs text-primary">
                {t('bo.menu.modifiers.required')}
              </span>
            )}
          </div>
        )
      })}
      <FormField control={control} name="modifierLinks" render={() => <FormMessage />} />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => links.append({ groupId: '', min: 0, max: 1 })}
      >
        <Plus />
        {t('bo.menu.editor.addModifier')}
      </Button>
    </Section>
  )
}

/* ─── Availability ─── */

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const

export function AvailabilitySection() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const { control } = useFormContext<ItemFormValues>()
  const lookups = useInventoryLookups()
  const timed = useWatch({ control, name: 'timed' })

  const switchRow = (name: 'isVisible' | 'isAvailable' | 'timed', label: string, hint: string) => (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="flex flex-row items-center justify-between gap-4 space-y-0 rounded-lg border p-3">
          <div>
            <FormLabel>{label}</FormLabel>
            <FormDescription>{hint}</FormDescription>
          </div>
          <FormControl>
            <Switch checked={field.value} onCheckedChange={field.onChange} />
          </FormControl>
        </FormItem>
      )}
    />
  )

  return (
    <div className="space-y-4">
      <Section title={t('bo.menu.editor.status')}>
        {switchRow('isVisible', t('bo.menu.fields.isVisible'), t('bo.menu.editor.visibleHint'))}
        {switchRow(
          'isAvailable',
          t('bo.menu.fields.isAvailable'),
          t('bo.menu.editor.availableHint'),
        )}
        <FormField
          control={control}
          name="soldOutUntil"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('bo.menu.fields.soldOutUntil')}</FormLabel>
              <div className="flex gap-2">
                <FormControl>
                  <Input
                    type="datetime-local"
                    className="num max-w-60"
                    value={field.value ? toLocalInput(field.value) : ''}
                    onChange={(e) =>
                      field.onChange(
                        e.target.value
                          ? new Date(`${e.target.value}:00+04:00`).toISOString()
                          : null,
                      )
                    }
                  />
                </FormControl>
                {field.value && (
                  <Button type="button" variant="ghost" onClick={() => field.onChange(null)}>
                    {t('common.clear')}
                  </Button>
                )}
              </div>
              <FormDescription>{t('bo.menu.editor.soldOutHint')}</FormDescription>
            </FormItem>
          )}
        />
      </Section>

      <Section title={t('bo.menu.editor.schedule')}>
        <FormField
          control={control}
          name="days"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('bo.menu.fields.days')}</FormLabel>
              <ToggleChips
                aria-label={t('bo.menu.fields.days')}
                value={field.value}
                onChange={(v) => field.onChange([...v].sort())}
                options={WEEKDAYS.map((d) => ({ value: d, label: t(`bo.days.${d}`) }))}
              />
              <FormMessage />
            </FormItem>
          )}
        />
        {switchRow('timed', t('bo.menu.fields.timed'), t('bo.menu.editor.timedHint'))}
        {timed && (
          <div className="grid max-w-sm grid-cols-2 gap-3">
            {(['from', 'to'] as const).map((k) => (
              <FormField
                key={k}
                control={control}
                name={`availability.${k}`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">{t(`bo.common.${k}`)}</FormLabel>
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
      </Section>

      <Section title={t('bo.menu.fields.branches')} description={t('bo.menu.editor.branchesHint')}>
        <FormField
          control={control}
          name="branchIds"
          render={({ field }) => (
            <ToggleChips
              aria-label={t('bo.menu.fields.branches')}
              value={field.value}
              onChange={field.onChange}
              options={(lookups.data?.branches ?? []).map((b) => ({
                value: b.id,
                label: f.localized(b),
              }))}
            />
          )}
        />
      </Section>
    </div>
  )
}

/** ISO → "yyyy-MM-ddTHH:mm" in Dubai time for <input type="datetime-local">. */
function toLocalInput(iso: string) {
  const d = new Date(new Date(iso).getTime() + 4 * 3600_000)
  return d.toISOString().slice(0, 16)
}
