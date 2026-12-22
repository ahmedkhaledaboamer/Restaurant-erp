import { zodResolver } from '@hookform/resolvers/zod'
import { Info, Save } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ErrorState } from '@/components/shared/empty-state'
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
import { Skeleton } from '@/components/ui/skeleton'
import { applyFieldErrors, onBoError } from '@/features/inventory/api/bo-cache'
import { useUpdateVatSettings, useVatSettings } from '@/features/vat/api/use-vat'
import {
  VAT_PERIODICITY,
  type VatSettings,
  type VatSettingsValues,
  vatSettingsSchema,
} from '@/features/vat/schemas/vat.schema'
import { usePermission } from '@/hooks/use-permission'
import { SettingsSection } from './settings-section'

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

const toValues = (s: VatSettings): VatSettingsValues => ({
  trn: s.trn,
  rate: s.rate,
  periodicity: s.periodicity,
  firstMonth: s.firstMonth,
})

/**
 * Tax registration number, VAT rate and return periods. Used on the VAT screen and ready to be
 * mounted on the consolidated settings page.
 */
export function VatSettingsSection({
  onSaved,
  stacked,
}: {
  onSaved?: () => void
  /** Single column (inside a sheet) */
  stacked?: boolean
}) {
  const { t, i18n } = useTranslation()
  const settings = useVatSettings()
  const update = useUpdateVatSettings()
  const canEdit = usePermission(['settings.edit', 'accounting.edit'], 'any')
  const form = useForm<VatSettingsValues>({
    resolver: zodResolver(vatSettingsSchema),
    defaultValues: { trn: '', rate: 5, periodicity: 'quarterly', firstMonth: 1 },
  })
  const { reset } = form

  useEffect(() => {
    if (settings.data) reset(toValues(settings.data))
  }, [settings.data, reset])

  const monthName = (m: number) =>
    new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-AE' : 'en-AE', {
      month: 'long',
      timeZone: 'UTC',
    }).format(Date.UTC(2026, m - 1, 1))

  const onSubmit = form.handleSubmit((values) =>
    update.mutate(values, {
      onSuccess: (saved) => {
        reset(toValues(saved))
        toast.success(t('fin.vat.settingsSaved'))
        onSaved?.()
      },
      onError: (e) => {
        if (!applyFieldErrors(e, form.setError)) onBoError(e)
      },
    }),
  )

  return (
    <SettingsSection
      id="vat-settings"
      className={stacked ? 'lg:grid-cols-1 lg:gap-4' : undefined}
      title={t('fin.vat.settingsTitle')}
      description={t('fin.vat.settingsDescription')}
    >
      {settings.isPending ? (
        <div className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-2/3" />
        </div>
      ) : settings.isError ? (
        <ErrorState compact error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-5" noValidate>
            <fieldset disabled={!canEdit} className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="trn"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>{t('fin.vat.trn')}</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        dir="ltr"
                        inputMode="numeric"
                        maxLength={15}
                        autoComplete="off"
                        className="num"
                      />
                    </FormControl>
                    <FormDescription>{t('fin.vat.trnHint')}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="rate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.vat.rate')}</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value ?? ''}
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        inputMode="decimal"
                        className="num"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="periodicity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.vat.periodicity')}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={!canEdit}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {VAT_PERIODICITY.map((p) => (
                          <SelectItem key={p} value={p}>
                            {t(`fin.vat.periodicities.${p}`)}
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
                name="firstMonth"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>{t('fin.vat.firstMonth')}</FormLabel>
                    <Select
                      value={String(field.value)}
                      onValueChange={(v) => field.onChange(Number(v))}
                      disabled={!canEdit}
                    >
                      <FormControl>
                        <SelectTrigger className="sm:w-64">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {MONTHS.map((m) => (
                          <SelectItem key={m} value={String(m)}>
                            {monthName(m)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>{t('fin.vat.firstMonthHint')}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </fieldset>
            <p className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              {settings.data.pricesIncludeVat
                ? t('fin.vat.pricesInclusive')
                : t('fin.vat.pricesExclusive')}
            </p>
            {canEdit && (
              <div className="flex justify-end">
                <Button type="submit" loading={update.isPending} disabled={!form.formState.isDirty}>
                  <Save />
                  {t('common.save')}
                </Button>
              </div>
            )}
          </form>
        </Form>
      )}
    </SettingsSection>
  )
}
