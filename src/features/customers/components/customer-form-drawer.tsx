import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Form, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  SelectField,
  SwitchField,
  TextAreaField,
  TextField,
} from '@/features/employees/components/form-fields'
import { isApiError } from '@/services/api'
import { useCreateCustomer, useUpdateCustomer } from '../api/use-customers'
import {
  CUSTOMER_TAGS,
  type CrmCustomer,
  type CustomerFormValues,
  type CustomerPayload,
  customerFormSchema,
} from '../schemas/crm.schema'

const toValues = (c: CrmCustomer | null): CustomerFormValues => ({
  name: c?.name ?? '',
  phone: c?.phone.replace(/^\+971/, '') ?? '',
  email: c?.email ?? '',
  language: c?.language ?? 'en',
  birthday: c?.birthday ?? '',
  notes: c?.notes ?? '',
  manualTags: c?.manualTags ?? [],
  marketingOptIn: c?.marketingOptIn ?? true,
})

export function CustomerFormDrawer({
  open,
  onOpenChange,
  customer,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer: CrmCustomer | null
  onCreated?: (customer: CrmCustomer) => void
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const create = useCreateCustomer()
  const update = useUpdateCustomer()
  const form = useForm<CustomerFormValues, unknown, CustomerPayload>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: toValues(customer),
  })
  useEffect(() => {
    if (open) form.reset(toValues(customer))
  }, [open, customer, form])

  const requestClose = async () => {
    if (form.formState.isDirty) {
      const ok = await confirm({
        title: t('common.discardTitle'),
        description: t('common.discardDescription'),
        confirmLabel: t('common.discard'),
        destructive: true,
      })
      if (!ok) return
    }
    onOpenChange(false)
  }

  const onSubmit = form.handleSubmit(async (payload) => {
    try {
      if (customer) await update.mutateAsync({ id: customer.id, payload })
      else onCreated?.(await create.mutateAsync(payload))
      onOpenChange(false)
    } catch (error) {
      if (isApiError(error) && error.fieldErrors)
        for (const [field, message] of Object.entries(error.fieldErrors))
          form.setError(field as keyof CustomerFormValues, { message })
    }
  })

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : void requestClose())}>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {customer ? t('crm.customers.editTitle') : t('crm.customers.createTitle')}
          </SheetTitle>
          <SheetDescription>{t('crm.customers.formDescription')}</SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form
            onSubmit={(e) => void onSubmit(e)}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
          >
            <SheetBody className="space-y-4">
              <TextField control={form.control} name="name" label={t('crm.fields.name')} required />
              <TextField
                control={form.control}
                name="phone"
                label={t('crm.fields.phone')}
                prefix="+971"
                inputMode="tel"
                dir="ltr"
                placeholder="50 123 4567"
                required
              />
              <TextField
                control={form.control}
                name="email"
                label={t('crm.fields.email')}
                type="email"
                inputMode="email"
                dir="ltr"
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  control={form.control}
                  name="language"
                  label={t('crm.fields.language')}
                  options={[
                    { value: 'en', label: 'English' },
                    { value: 'ar', label: 'العربية' },
                  ]}
                />
                <TextField
                  control={form.control}
                  name="birthday"
                  label={t('crm.fields.birthday')}
                  placeholder="MM-DD"
                  dir="ltr"
                  description={t('crm.fields.birthdayHint')}
                />
              </div>
              <FormField
                control={form.control}
                name="manualTags"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('crm.fields.tags')}</FormLabel>
                    <div className="flex flex-wrap gap-4 pt-1">
                      {CUSTOMER_TAGS.map((tag) => (
                        <label key={tag} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={field.value.includes(tag)}
                            onCheckedChange={(v) =>
                              field.onChange(
                                v ? [...field.value, tag] : field.value.filter((x) => x !== tag),
                              )
                            }
                          />
                          {t(`crm.tags.${tag}`)}
                        </label>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">{t('crm.fields.tagsHint')}</p>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <SwitchField
                control={form.control}
                name="marketingOptIn"
                label={t('crm.fields.marketingOptIn')}
                description={t('crm.fields.marketingOptInHint')}
              />
              <TextAreaField
                control={form.control}
                name="notes"
                label={t('crm.fields.notes')}
                rows={3}
              />
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => void requestClose()}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={create.isPending || update.isPending}>
                {customer ? t('common.saveChanges') : t('crm.customers.create')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
