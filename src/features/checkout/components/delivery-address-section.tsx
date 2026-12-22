import { Briefcase, Home, MapPin, Plus } from 'lucide-react'
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/components/ui/checkbox'
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Address } from '@/features/customer-account/schemas/customer.schema'
import type { DeliveryZone } from '@/features/customer-menu/schemas/menu.schema'
import { useLocale } from '@/hooks/use-locale'
import { type CheckoutValues, NEW_ADDRESS } from '../schemas/checkout.schema'
import { MapPicker } from './map-picker'

const LABEL_ICONS = { home: Home, work: Briefcase, other: MapPin } as const
export const shopField = 'h-12 rounded-xl text-base'

export function ZoneInfo({ zone }: { zone: DeliveryZone }) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  return (
    <p className="rounded-xl bg-muted/60 px-3 py-2.5 text-sm text-muted-foreground">
      {t('shop.zone.info', {
        fee: currency(zone.fee),
        min: currency(zone.minOrder),
        from: zone.etaMinutes[0],
        to: zone.etaMinutes[1],
      })}
      {zone.freeDeliveryOver != null && (
        <> · {t('shop.zone.freeOver', { amount: currency(zone.freeDeliveryOver) })}</>
      )}
    </p>
  )
}

interface DeliveryAddressSectionProps {
  zones: DeliveryZone[]
  addresses: Address[]
  signedIn: boolean
}

export function DeliveryAddressSection({
  zones,
  addresses,
  signedIn,
}: DeliveryAddressSectionProps) {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const form = useFormContext<CheckoutValues>()
  const addressId = form.watch('addressId')
  const zoneId = form.watch('address.zoneId')
  const isNew = addressId === NEW_ADDRESS
  const savedZone = zones.find((z) => z.id === addresses.find((a) => a.id === addressId)?.zoneId)
  const zone = isNew ? zones.find((z) => z.id === zoneId) : savedZone

  return (
    <div className="space-y-4">
      {addresses.length > 0 && (
        <RadioGroup
          value={addressId}
          onValueChange={(v) => form.setValue('addressId', v, { shouldValidate: false })}
          aria-label={t('shop.checkout.address')}
        >
          {addresses.map((a) => {
            const Icon = LABEL_ICONS[a.label]
            const z = zones.find((x) => x.id === a.zoneId)
            return (
              <RadioCard key={a.id} value={a.id} className="flex-row items-center gap-3 p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted">
                  <Icon className="size-5 text-muted-foreground" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {t(`shop.address.labels.${a.label}`)}
                    {a.isDefault && (
                      <span className="ms-2 text-xs font-medium text-primary">
                        {t('shop.address.default')}
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {a.building}, {a.apartment} · {z ? localized(z) : ''}
                  </span>
                </span>
                {z && (
                  <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                    {currency(z.fee)}
                  </span>
                )}
              </RadioCard>
            )
          })}
          <RadioCard value={NEW_ADDRESS} className="flex-row items-center gap-3 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10">
              <Plus className="size-5 text-primary" aria-hidden />
            </span>
            <span className="font-medium">{t('shop.address.new')}</span>
          </RadioCard>
        </RadioGroup>
      )}

      {isNew && (
        <div className="space-y-4">
          <FormField
            control={form.control}
            name="address.zoneId"
            render={({ field }) => (
              <FormItem>
                <FormLabel required>{t('shop.address.zone')}</FormLabel>
                <Select value={field.value || undefined} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className={shopField}>
                      <SelectValue placeholder={t('shop.address.zonePlaceholder')} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {zones.map((z) => (
                      <SelectItem key={z.id} value={z.id} className="min-h-10">
                        {localized(z)} · {currency(z.fee)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <FormField
              control={form.control}
              name="address.building"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t('shop.address.building')}</FormLabel>
                  <FormControl>
                    <Input {...field} className={shopField} autoComplete="address-line1" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="address.apartment"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t('shop.address.apartment')}</FormLabel>
                  <FormControl>
                    <Input {...field} className={shopField} autoComplete="address-line2" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="address.street"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('shop.address.street')}</FormLabel>
                <FormControl>
                  <Input {...field} className={shopField} autoComplete="street-address" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="address.landmark"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('shop.address.landmark')}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    className={shopField}
                    placeholder={t('shop.address.landmarkPlaceholder')}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <MapPicker
            lat={form.watch('address.lat')}
            lng={form.watch('address.lng')}
            onChange={({ lat, lng }) => {
              form.setValue('address.lat', lat)
              form.setValue('address.lng', lng)
            }}
          />
          {signedIn && (
            <FormField
              control={form.control}
              name="saveAddress"
              render={({ field }) => (
                <FormItem className="flex-row items-center gap-3">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(v) => field.onChange(v === true)}
                    />
                  </FormControl>
                  <FormLabel className="font-normal">{t('shop.address.saveForLater')}</FormLabel>
                </FormItem>
              )}
            />
          )}
        </div>
      )}

      {zone && <ZoneInfo zone={zone} />}
    </div>
  )
}
