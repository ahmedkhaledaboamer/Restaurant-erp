import { zodResolver } from '@hookform/resolvers/zod'
import { Info, Percent } from 'lucide-react'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/shared/empty-state'
import { ImageUpload } from '@/components/shared/image-upload'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { useRestaurantProfile, useUpdateRestaurantProfile } from '../api/use-settings'
import {
  type RestaurantProfile,
  type RestaurantProfileInput,
  restaurantProfileSchema,
} from '../schemas/settings.schema'
import { OpeningHoursEditor } from './opening-hours-editor'
import { SettingsSection, UnsavedChangesBar } from './settings-section'

/** Live example of how service charge + VAT apply to a bill (UAE: VAT is charged on the service charge too). */
function ChargesPreview({
  vat,
  service,
  inclusive,
}: {
  vat: number
  service: number
  inclusive: boolean
}) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const subtotal = 100
  const serviceAmount = (subtotal * service) / 100
  const taxable = subtotal + serviceAmount
  const vatAmount = inclusive ? (taxable * vat) / (100 + vat) : (taxable * vat) / 100
  const total = inclusive ? taxable : taxable + vatAmount
  const rows = [
    { label: t('settings.preview.subtotal'), value: subtotal },
    { label: t('settings.preview.service', { rate: service }), value: serviceAmount },
    {
      label: inclusive
        ? t('settings.preview.vatIncluded', { rate: vat })
        : t('settings.preview.vat', { rate: vat }),
      value: vatAmount,
      muted: inclusive,
    },
  ]
  return (
    <div className="rounded-lg border bg-muted/30 p-4 text-sm" aria-live="polite">
      <p className="mb-3 flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Info className="size-3.5" aria-hidden />
        {t('settings.preview.title')}
      </p>
      <dl className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.label} className="flex justify-between gap-4">
            <dt className={r.muted ? 'text-muted-foreground' : undefined}>{r.label}</dt>
            <dd className="num">{currency(r.value)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t pt-2 font-semibold">
          <dt>{t('settings.preview.total')}</dt>
          <dd className="num">{currency(total)}</dd>
        </div>
      </dl>
    </div>
  )
}

function ProfileSkeleton() {
  return (
    <div className="space-y-8" aria-busy>
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="grid gap-4 lg:grid-cols-[280px_1fr] lg:gap-8">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-52" />
          </div>
          <Skeleton className="h-56 rounded-xl" />
        </div>
      ))}
    </div>
  )
}

/**
 * `general` = brand, contact & hours; `tax` = service charge & VAT-inclusive pricing (the TRN and the
 * VAT rate are edited by `VatSettingsSection`, which owns VAT returns); `all` = everything.
 */
export type ProfilePart = 'all' | 'general' | 'tax'

function ProfileForm({ profile, part }: { profile: RestaurantProfile; part: ProfilePart }) {
  const { t } = useTranslation()
  const canEdit = usePermission('settings.edit')
  const save = useUpdateRestaurantProfile()
  const form = useForm<RestaurantProfileInput, unknown, RestaurantProfile>({
    resolver: zodResolver(restaurantProfileSchema),
    defaultValues: profile,
  })
  useEffect(() => form.reset(profile), [profile, form])

  const [vat, service, inclusive] = useWatch({
    control: form.control,
    name: ['vatPercent', 'serviceChargePercent', 'pricesIncludeVat'],
  })
  const onSubmit = form.handleSubmit((values) => save.mutate(values))
  const disabled = !canEdit
  const showGeneral = part !== 'tax'
  const showTax = part !== 'general'
  const showVatFields = part === 'all'

  const percentField = (
    name: 'vatPercent' | 'serviceChargePercent',
    label: string,
    hint: string,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel required>{label}</FormLabel>
          <FormControl>
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step={0.5}
              disabled={disabled}
              trailing={<Percent className="me-2" />}
              className="num"
              {...field}
              value={field.value as number | string}
            />
          </FormControl>
          <FormDescription>{hint}</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  )

  return (
    <Form {...form}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-8 pb-20" noValidate>
        {showGeneral && (
          <SettingsSection
            id="settings-brand"
            title={t('settings.profile.brandTitle')}
            description={t('settings.profile.brandDescription')}
          >
            <FormField
              control={form.control}
              name="logoUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('settings.profile.logo')}</FormLabel>
                  <ImageUpload
                    value={field.value}
                    onChange={field.onChange}
                    shape="square"
                    maxSize={512}
                    disabled={disabled}
                    hint={t('settings.profile.logoHint')}
                  />
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="nameEn"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>{t('settings.profile.nameEn')}</FormLabel>
                    <FormControl>
                      <Input dir="ltr" lang="en" disabled={disabled} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="nameAr"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>{t('settings.profile.nameAr')}</FormLabel>
                    <FormControl>
                      <Input dir="rtl" lang="ar" disabled={disabled} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </SettingsSection>
        )}

        {showGeneral && (
          <SettingsSection
            id="settings-contact"
            title={t('settings.profile.contactTitle')}
            description={t('settings.profile.contactDescription')}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>{t('settings.profile.email')}</FormLabel>
                    <FormControl>
                      <Input type="email" dir="ltr" disabled={disabled} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>{t('settings.profile.phone')}</FormLabel>
                    <FormControl>
                      <Input
                        type="tel"
                        dir="ltr"
                        placeholder="+97144501200"
                        className="num"
                        disabled={disabled}
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>{t('settings.profile.phoneHint')}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t('settings.profile.address')}</FormLabel>
                  <FormControl>
                    <Textarea rows={2} disabled={disabled} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </SettingsSection>
        )}

        {showTax && (
          <SettingsSection
            id="settings-tax"
            title={t('settings.profile.taxTitle')}
            description={t('settings.profile.taxDescription')}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {showVatFields && (
                <FormField
                  control={form.control}
                  name="trn"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required>{t('settings.profile.trn')}</FormLabel>
                      <FormControl>
                        <Input
                          dir="ltr"
                          inputMode="numeric"
                          maxLength={15}
                          className="font-mono tracking-wider"
                          disabled={disabled}
                          {...field}
                          onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ''))}
                        />
                      </FormControl>
                      <FormDescription>{t('settings.profile.trnHint')}</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              <FormItem>
                <FormLabel>{t('settings.profile.currency')}</FormLabel>
                <FormControl>
                  <Input
                    value={t('settings.profile.currencyValue')}
                    readOnly
                    disabled
                    aria-readonly
                  />
                </FormControl>
                <FormDescription>{t('settings.profile.currencyHint')}</FormDescription>
              </FormItem>
              {showVatFields &&
                percentField(
                  'vatPercent',
                  t('settings.profile.vat'),
                  t('settings.profile.vatHint'),
                )}
              {percentField(
                'serviceChargePercent',
                t('settings.profile.serviceCharge'),
                t('settings.profile.serviceChargeHint'),
              )}
            </div>
            <FormField
              control={form.control}
              name="pricesIncludeVat"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between gap-4 rounded-lg border p-3 shadow-soft">
                  <div className="space-y-0.5">
                    <FormLabel>{t('settings.profile.pricesIncludeVat')}</FormLabel>
                    <FormDescription>{t('settings.profile.pricesIncludeVatHint')}</FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={disabled}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <ChargesPreview
              vat={Number(vat) || 0}
              service={Number(service) || 0}
              inclusive={Boolean(inclusive)}
            />
          </SettingsSection>
        )}

        {showGeneral && (
          <SettingsSection
            id="settings-hours"
            title={t('settings.profile.hoursTitle')}
            description={t('settings.profile.hoursDescription')}
          >
            <OpeningHoursEditor
              control={form.control}
              setValue={form.setValue}
              disabled={disabled}
            />
          </SettingsSection>
        )}

        <UnsavedChangesBar
          visible={canEdit && form.formState.isDirty}
          saving={save.isPending}
          onDiscard={() => form.reset(profile)}
          label={t('common.unsavedChanges')}
          discardLabel={t('common.discard')}
          saveLabel={t('common.saveChanges')}
        />
      </form>
    </Form>
  )
}

export function RestaurantProfilePage({ part = 'general' }: { part?: ProfilePart }) {
  const query = useRestaurantProfile()
  if (query.isPending) return <ProfileSkeleton />
  if (query.isError)
    return (
      <ErrorState
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    )
  return <ProfileForm profile={query.data} part={part} />
}
