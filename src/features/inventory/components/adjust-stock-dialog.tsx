import { zodResolver } from '@hookform/resolvers/zod'
import { Minus, Plus, ShieldCheck } from 'lucide-react'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Combobox } from '@/components/back-office/combobox'
import { Segmented } from '@/components/back-office/segmented'
import { useBoFormat } from '@/components/back-office/use-bo-format'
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
import { Textarea } from '@/components/ui/textarea'
import { applyFieldErrors } from '../api/bo-cache'
import { useAdjustStock, useIngredient } from '../api/use-inventory'
import { useInventoryOptions } from '../api/use-inventory-options'
import { convertQty } from '../lib/units'
import {
  ADJUSTMENT_REASONS,
  type AdjustmentFormValues,
  adjustmentFormSchema,
} from '../schemas/inventory.schema'
import { ConversionHint, parseQty, QtyUnitInput } from './qty-unit-input'

/** Manual stock correction: needs inventory.adjustStock, always audited with a reason. */
export function AdjustStockDialog({
  open,
  onOpenChange,
  ingredientId,
  storeId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  ingredientId?: string
  storeId?: string
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const options = useInventoryOptions(open)
  const adjust = useAdjustStock()
  const form = useForm<AdjustmentFormValues>({ resolver: zodResolver(adjustmentFormSchema) })

  useEffect(() => {
    if (!open) return
    const ing = options.ingredient(ingredientId)
    form.reset({
      ingredientId: ingredientId ?? '',
      storeId:
        storeId ??
        options.stores.find((s) => s.kind === 'kitchen')?.id ??
        options.stores[0]?.id ??
        '',
      direction: 'out',
      qty: '' as unknown as number,
      unit: ing?.baseUnit ?? 'g',
      reason: 'correction',
      note: '',
    })
  }, [open, ingredientId, storeId, options.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const [selectedId, store, direction, qty, unit] = useWatch({
    control: form.control,
    name: ['ingredientId', 'storeId', 'direction', 'qty', 'unit'],
  })
  const ingredient = options.ingredient(selectedId)
  const detail = useIngredient(selectedId ?? '', open && Boolean(selectedId))
  const before = detail.data?.ingredient.byStore[store] ?? 0

  let after: number | null = null
  const n = parseQty(qty)
  if (ingredient && Number.isFinite(n) && n > 0) {
    try {
      const delta = convertQty(n, unit, ingredient.baseUnit)
      after = before + (direction === 'in' ? delta : -delta)
    } catch {
      after = null
    }
  }

  const onSubmit = form.handleSubmit((values) =>
    adjust.mutate(values, {
      onSuccess: () => onOpenChange(false),
      onError: (e) => applyFieldErrors(e, form.setError),
    }),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="space-y-4" noValidate>
            <DialogHeader>
              <DialogTitle>{t('bo.inventory.adjust.title')}</DialogTitle>
              <DialogDescription>{t('bo.inventory.adjust.description')}</DialogDescription>
            </DialogHeader>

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

            <div className="grid gap-4 sm:grid-cols-2">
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
              <FormField
                control={form.control}
                name="direction"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.inventory.adjust.direction')}</FormLabel>
                    <Segmented
                      value={field.value}
                      onChange={field.onChange}
                      aria-label={t('bo.inventory.adjust.direction')}
                      className="flex w-full [&>*]:flex-1"
                      options={[
                        { value: 'out', label: t('bo.inventory.adjust.out'), icon: Minus },
                        { value: 'in', label: t('bo.inventory.adjust.in'), icon: Plus },
                      ]}
                    />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="qty"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t('bo.common.qty')}</FormLabel>
                  <FormControl>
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
                  </FormControl>
                  <ConversionHint qty={field.value} unit={unit} ingredient={ingredient} />
                  <FormMessage />
                </FormItem>
              )}
            />

            {ingredient && (
              <div className="num grid grid-cols-2 gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">
                    {t('bo.inventory.adjust.before')}
                  </div>
                  <div className="font-medium">{f.stockQty(before, ingredient.baseUnit)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">
                    {t('bo.inventory.adjust.after')}
                  </div>
                  <div
                    className={
                      after !== null && after < 0 ? 'font-medium text-destructive' : 'font-medium'
                    }
                  >
                    {after === null ? '—' : f.stockQty(after, ingredient.baseUnit)}
                  </div>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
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
                        {ADJUSTMENT_REASONS.map((r) => (
                          <SelectItem key={r} value={r}>
                            {t(`bo.reasons.${r}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="note"
                render={({ field }) => (
                  <FormItem className="sm:row-span-2">
                    <FormLabel>{t('bo.common.note')}</FormLabel>
                    <FormControl>
                      <Textarea rows={2} maxLength={200} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="size-3.5 shrink-0" />
              {t('bo.inventory.adjust.audited')}
            </p>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={adjust.isPending}>
                {t('bo.inventory.adjust.submit')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
