import { zodResolver } from '@hookform/resolvers/zod'
import { Star } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ToggleChips } from '@/components/back-office/toggle-chips'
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
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import { useSaveSupplier } from '@/features/purchasing/api/use-purchasing'
import { cn } from '@/lib/utils'
import {
  PAYMENT_TERMS,
  type Supplier,
  type SupplierFormValues,
  supplierFormSchema,
} from '../schemas/supplier.schema'

/** Star rating shown read-only (tables, profile). */
export function Stars({ value, className }: { value: number; className?: string }) {
  const { t } = useTranslation()
  return (
    <span
      className={cn('inline-flex items-center gap-0.5', className)}
      role="img"
      aria-label={t('bo.suppliers.ratingLabel', { value })}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={cn(
            'size-3.5',
            n <= Math.round(value) ? 'fill-gold text-gold' : 'text-muted-foreground/40',
          )}
        />
      ))}
    </span>
  )
}

export function SupplierSheet({
  supplier,
  open,
  onOpenChange,
  onSaved,
}: {
  supplier: Supplier | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: (id: string) => void
}) {
  const { t } = useTranslation()
  const options = useInventoryOptions(open)
  const save = useSaveSupplier()
  const form = useForm<SupplierFormValues>({ resolver: zodResolver(supplierFormSchema) })

  useEffect(() => {
    if (!open) return
    form.reset({
      nameEn: supplier?.nameEn ?? '',
      nameAr: supplier?.nameAr ?? '',
      contactName: supplier?.contactName ?? '',
      phone: supplier?.phone ?? '+971',
      email: supplier?.email ?? '',
      trn: supplier?.trn ?? '',
      address: supplier?.address ?? '',
      categories: supplier?.categories ?? [],
      paymentTerms: supplier?.paymentTerms ?? 'net30',
      rating: supplier?.rating ?? 4,
      openingBalance: supplier?.openingBalance ?? 0,
      isActive: supplier?.isActive ?? true,
    })
  }, [open, supplier]) // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(
      { id: supplier?.id ?? null, values },
      {
        onSuccess: (saved) => {
          onOpenChange(false)
          onSaved?.(saved.id)
        },
        onError: (e) => applyFieldErrors(e, form.setError),
      },
    ),
  )

  const text = (
    name: 'nameEn' | 'nameAr' | 'contactName' | 'phone' | 'email' | 'trn' | 'address',
    props: React.ComponentProps<typeof Input> = {},
    description?: string,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t(`bo.suppliers.fields.${name}`)}</FormLabel>
          <FormControl>
            <Input {...props} {...field} />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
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
              <SheetTitle>{supplier ? t('bo.suppliers.edit') : t('bo.suppliers.new')}</SheetTitle>
              <SheetDescription>{t('bo.suppliers.formDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {text('nameEn', { dir: 'ltr' })}
                {text('nameAr', { dir: 'rtl' })}
                {text('contactName')}
                {text(
                  'phone',
                  { dir: 'ltr', inputMode: 'tel', className: 'num' },
                  t('bo.suppliers.phoneHint'),
                )}
                {text('email', { dir: 'ltr', type: 'email', inputMode: 'email' })}
                {text(
                  'trn',
                  { dir: 'ltr', inputMode: 'numeric', className: 'num', maxLength: 15 },
                  t('bo.suppliers.trnHint'),
                )}
              </div>
              {text('address')}

              <FormField
                control={form.control}
                name="categories"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.suppliers.fields.categories')}</FormLabel>
                    <ToggleChips
                      value={field.value ?? []}
                      onChange={field.onChange}
                      options={options.categoryOptions}
                      aria-label={t('bo.suppliers.fields.categories')}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  control={form.control}
                  name="paymentTerms"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.suppliers.fields.paymentTerms')}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {PAYMENT_TERMS.map((term) => (
                            <SelectItem key={term} value={term}>
                              {t(`bo.suppliers.terms.${term}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="rating"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.suppliers.fields.rating')}</FormLabel>
                      <div
                        className="flex h-10 items-center gap-1"
                        role="radiogroup"
                        aria-label={t('bo.suppliers.fields.rating')}
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            role="radio"
                            aria-checked={Number(field.value) === n}
                            aria-label={t('bo.suppliers.ratingLabel', { value: n })}
                            onClick={() => field.onChange(n)}
                            className="rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                          >
                            <Star
                              className={cn(
                                'size-5',
                                n <= Number(field.value)
                                  ? 'fill-gold text-gold'
                                  : 'text-muted-foreground/40',
                              )}
                            />
                          </button>
                        ))}
                      </div>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="openingBalance"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.suppliers.fields.openingBalance')}</FormLabel>
                      <FormControl>
                        <Input
                          inputMode="decimal"
                          className="num text-end"
                          trailing={<span className="text-xs">AED</span>}
                          {...field}
                          value={field.value ?? ''}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between gap-4 space-y-0 rounded-lg border p-3">
                    <div>
                      <FormLabel>{t('bo.suppliers.fields.isActive')}</FormLabel>
                      <FormDescription>{t('bo.suppliers.activeHint')}</FormDescription>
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
