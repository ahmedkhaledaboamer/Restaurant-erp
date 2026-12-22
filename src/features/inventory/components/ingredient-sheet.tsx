import { zodResolver } from '@hookform/resolvers/zod'
import { Snowflake, Sun, Thermometer } from 'lucide-react'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/back-office/segmented'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Button } from '@/components/ui/button'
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
import { Switch } from '@/components/ui/switch'
import { applyFieldErrors } from '../api/bo-cache'
import { useSaveIngredient } from '../api/use-inventory'
import { useInventoryOptions } from '../api/use-inventory-options'
import {
  type Ingredient,
  type IngredientFormValues,
  ingredientFormSchema,
  PURCHASE_UNITS,
  STOCK_UNITS,
} from '../schemas/inventory.schema'

const NO_SUPPLIER = '__none'

export function IngredientSheet({
  ingredient,
  open,
  onOpenChange,
}: {
  ingredient: (Ingredient & { onHand?: number }) | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const options = useInventoryOptions(open)
  const save = useSaveIngredient()
  const form = useForm<IngredientFormValues>({ resolver: zodResolver(ingredientFormSchema) })

  useEffect(() => {
    if (!open) return
    form.reset({
      nameEn: ingredient?.nameEn ?? '',
      nameAr: ingredient?.nameAr ?? '',
      sku: ingredient?.sku ?? '',
      category: ingredient?.category ?? 'produce',
      baseUnit: ingredient?.baseUnit ?? 'g',
      purchaseUnit: ingredient?.purchaseUnit ?? 'kg',
      purchaseFactor: ingredient?.purchaseFactor ?? 1000,
      minStock: ingredient?.minStock ?? 0,
      reorderQty: ingredient?.reorderQty ?? 1,
      defaultSupplierId: ingredient?.defaultSupplierId ?? null,
      lastPrice: ingredient?.lastPrice ?? 0,
      shelfLifeDays: ingredient?.shelfLifeDays ?? 7,
      storage: ingredient?.storage ?? 'chilled',
      isActive: ingredient?.isActive ?? true,
    })
  }, [open, ingredient]) // eslint-disable-line react-hooks/exhaustive-deps

  const [baseUnit, purchaseUnit, factor, lastPrice, minStock] = useWatch({
    control: form.control,
    name: ['baseUnit', 'purchaseUnit', 'purchaseFactor', 'lastPrice', 'minStock'],
  })
  const factorN = Number(factor) || 0
  const unitLocked = Boolean(ingredient && (ingredient.onHand ?? 0) !== 0)

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(
      { id: ingredient?.id ?? null, values },
      {
        onSuccess: () => onOpenChange(false),
        onError: (e) => applyFieldErrors(e, form.setError),
      },
    ),
  )

  const numberField = (
    name: 'purchaseFactor' | 'minStock' | 'reorderQty' | 'lastPrice' | 'shelfLifeDays',
    unitLabel: string,
    description?: string,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t(`bo.inventory.fields.${name}`)}</FormLabel>
          <FormControl>
            <Input
              inputMode="decimal"
              className="num text-end"
              trailing={<span className="text-xs">{unitLabel}</span>}
              {...field}
              value={field.value ?? ''}
            />
          </FormControl>
          {description && <FormDescription className="num">{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-xl">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>
                {ingredient ? t('bo.inventory.ingredient.edit') : t('bo.inventory.ingredient.new')}
              </SheetTitle>
              <SheetDescription>{t('bo.inventory.ingredient.formDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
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
                <FormField
                  control={form.control}
                  name="sku"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.inventory.fields.sku')}</FormLabel>
                      <FormControl>
                        <Input dir="ltr" className="font-mono uppercase" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.inventory.fields.category')}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {options.categoryOptions.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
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
                name="storage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.inventory.fields.storage')}</FormLabel>
                    <div>
                      <Segmented
                        value={field.value}
                        onChange={field.onChange}
                        aria-label={t('bo.inventory.fields.storage')}
                        options={[
                          { value: 'dry', label: t('bo.inventory.storage.dry'), icon: Sun },
                          {
                            value: 'chilled',
                            label: t('bo.inventory.storage.chilled'),
                            icon: Thermometer,
                          },
                          {
                            value: 'frozen',
                            label: t('bo.inventory.storage.frozen'),
                            icon: Snowflake,
                          },
                        ]}
                      />
                    </div>
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  control={form.control}
                  name="baseUnit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.inventory.fields.baseUnit')}</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={unitLocked}
                      >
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
                      {unitLocked && (
                        <FormDescription>{t('bo.inventory.ingredient.unitLocked')}</FormDescription>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="purchaseUnit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.inventory.fields.purchaseUnit')}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {PURCHASE_UNITS.map((u) => (
                            <SelectItem key={u} value={u}>
                              {f.unit(u)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                {numberField(
                  'purchaseFactor',
                  f.unit(baseUnit ?? 'g'),
                  factorN > 0
                    ? t('bo.inventory.ingredient.factorHint', {
                        pack: f.qty(1, purchaseUnit ?? 'kg', 0),
                        qty: f.stockQty(factorN, baseUnit ?? 'g'),
                      })
                    : undefined,
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {numberField(
                  'lastPrice',
                  `AED / ${f.unit(purchaseUnit ?? 'kg')}`,
                  factorN > 0 && Number(lastPrice) > 0
                    ? `= ${f.unitCost(Number(lastPrice) / factorN, baseUnit ?? 'g')}`
                    : undefined,
                )}
                <FormField
                  control={form.control}
                  name="defaultSupplierId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.common.supplier')}</FormLabel>
                      <Select
                        value={field.value ?? NO_SUPPLIER}
                        onValueChange={(v) => field.onChange(v === NO_SUPPLIER ? null : v)}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={NO_SUPPLIER}>{t('bo.common.none')}</SelectItem>
                          {options.supplierOptions.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                {numberField(
                  'minStock',
                  f.unit(baseUnit ?? 'g'),
                  Number(minStock) > 0
                    ? `= ${f.stockQty(Number(minStock), baseUnit ?? 'g')} · ${t('bo.inventory.ingredient.minStockHint')}`
                    : t('bo.inventory.ingredient.minStockHint'),
                )}
                {numberField(
                  'reorderQty',
                  f.unit(purchaseUnit ?? 'kg'),
                  t('bo.inventory.ingredient.reorderHint'),
                )}
                {numberField('shelfLifeDays', t('bo.settings.units.days'))}
              </div>

              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between gap-4 space-y-0 rounded-lg border p-3">
                    <div>
                      <FormLabel>{t('bo.inventory.fields.isActive')}</FormLabel>
                      <FormDescription>{t('bo.inventory.ingredient.activeHint')}</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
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
