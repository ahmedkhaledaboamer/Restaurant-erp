import { zodResolver } from '@hookform/resolvers/zod'
import { Briefcase, Home, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { ResponsiveSheet } from '@/components/storefront/responsive-sheet'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { MapPicker } from '@/features/checkout/components/map-picker'
import { useDeliveryZones } from '@/features/customer-menu/api/use-menu'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { isApiError } from '@/services/api'
import {
  useAddresses,
  useDeleteAddress,
  useSaveAddress,
  useSetDefaultAddress,
} from '../api/use-customer'
import {
  ADDRESS_LABELS,
  type Address,
  addressFormSchema,
  type AddressFormValues,
} from '../schemas/customer.schema'

const LABEL_ICONS = { home: Home, work: Briefcase, other: MapPin } as const
const field = 'h-12 rounded-xl text-base'

export function AddressesPage() {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const confirm = useConfirm()
  const addresses = useAddresses()
  const zones = useDeliveryZones()
  const remove = useDeleteAddress()
  const setDefault = useSetDefaultAddress()
  const [editing, setEditing] = useState<Address | null>(null)
  const [open, setOpen] = useState(false)

  const openForm = (address: Address | null) => {
    setEditing(address)
    setOpen(true)
  }

  let body
  if (addresses.isPending)
    body = (
      <div className="grid gap-3 sm:grid-cols-2" aria-busy="true">
        {Array.from({ length: 2 }, (_, i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
    )
  else if (addresses.isError)
    body = <ErrorState error={addresses.error} onRetry={() => void addresses.refetch()} />
  else if (!addresses.data.length)
    body = (
      <EmptyState
        icon={MapPin}
        title={t('shop.address.emptyTitle')}
        description={t('shop.address.emptyDescription')}
        action={
          <Button onClick={() => openForm(null)}>
            <Plus aria-hidden />
            {t('shop.address.add')}
          </Button>
        }
      />
    )
  else
    body = (
      <ul className="grid gap-3 sm:grid-cols-2">
        {addresses.data.map((a) => {
          const Icon = LABEL_ICONS[a.label]
          const zone = zones.data?.find((z) => z.id === a.zoneId)
          return (
            <li key={a.id} className="flex flex-col rounded-2xl border bg-card p-4 shadow-soft">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted">
                  <Icon className="size-5 text-muted-foreground" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-semibold">
                    {t(`shop.address.labels.${a.label}`)}
                    {a.isDefault && <Badge variant="brand">{t('shop.address.default')}</Badge>}
                  </p>
                  <p className="text-sm">
                    {a.building}, {a.apartment}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {[a.street, zone ? localized(zone) : null].filter(Boolean).join(' · ')}
                  </p>
                  {a.landmark && <p className="text-xs text-muted-foreground">{a.landmark}</p>}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-1">
                {!a.isDefault && (
                  <Button
                    variant="ghost"
                    className="h-11 rounded-xl"
                    onClick={() =>
                      setDefault.mutate(a.id, {
                        onSuccess: () => toast.success(t('shop.address.defaultSet')),
                        onError: (e) => toast.error(getErrorMessage(e)),
                      })
                    }
                    disabled={setDefault.isPending}
                  >
                    <Star aria-hidden />
                    {t('shop.address.makeDefault')}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 rounded-xl"
                  onClick={() => openForm(a)}
                  aria-label={t('shop.address.editNamed', {
                    label: t(`shop.address.labels.${a.label}`),
                  })}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive"
                  aria-label={t('shop.address.deleteNamed', {
                    label: t(`shop.address.labels.${a.label}`),
                  })}
                  onClick={async () => {
                    const ok = await confirm({
                      title: t('shop.address.deleteTitle'),
                      description: `${a.building}, ${a.apartment}`,
                      confirmLabel: t('common.delete'),
                      destructive: true,
                    })
                    if (ok)
                      remove.mutate(a.id, {
                        onSuccess: () => toast.success(t('shop.address.deleted')),
                        onError: (e) => toast.error(getErrorMessage(e)),
                      })
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    )

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t('shop.account.tabs.addresses')}</h2>
        {addresses.data && addresses.data.length > 0 && (
          <Button onClick={() => openForm(null)} className="h-11 rounded-xl">
            <Plus aria-hidden />
            {t('shop.address.add')}
          </Button>
        )}
      </div>
      {body}
      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        title={editing ? t('shop.address.editTitle') : t('shop.address.addTitle')}
      >
        {open && <AddressForm address={editing} onDone={() => setOpen(false)} />}
      </ResponsiveSheet>
    </div>
  )
}

function AddressForm({ address, onDone }: { address: Address | null; onDone: () => void }) {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const zones = useDeliveryZones()
  const save = useSaveAddress()
  const [makeDefault, setMakeDefault] = useState(address?.isDefault ?? false)
  const form = useForm<AddressFormValues>({
    resolver: zodResolver(addressFormSchema),
    defaultValues: address
      ? {
          label: address.label,
          zoneId: address.zoneId,
          building: address.building,
          apartment: address.apartment,
          street: address.street,
          landmark: address.landmark,
          lat: address.lat,
          lng: address.lng,
        }
      : {
          label: 'home',
          zoneId: '',
          building: '',
          apartment: '',
          street: '',
          landmark: '',
          lat: null,
          lng: null,
        },
  })

  return (
    <Form {...form}>
      <form
        noValidate
        className="mt-5 space-y-4"
        onSubmit={form.handleSubmit((values) =>
          save.mutate(
            { id: address?.id, payload: { ...values, isDefault: makeDefault } },
            {
              onSuccess: () => {
                toast.success(t('shop.address.saved'))
                onDone()
              },
              onError: (e) => {
                if (isApiError(e) && e.fieldErrors)
                  for (const [name, message] of Object.entries(e.fieldErrors))
                    form.setError(name as keyof AddressFormValues, { message })
                else toast.error(getErrorMessage(e))
              },
            },
          ),
        )}
      >
        <FormField
          control={form.control}
          name="label"
          render={({ field: f }) => (
            <FormItem>
              <FormLabel>{t('shop.address.label')}</FormLabel>
              <RadioGroup value={f.value} onValueChange={f.onChange} className="grid-cols-3">
                {ADDRESS_LABELS.map((label) => {
                  const Icon = LABEL_ICONS[label]
                  return (
                    <RadioCard
                      key={label}
                      value={label}
                      className="min-h-11 flex-row items-center justify-center gap-2 p-2"
                    >
                      <Icon className="size-4" aria-hidden />
                      {t(`shop.address.labels.${label}`)}
                    </RadioCard>
                  )
                })}
              </RadioGroup>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="zoneId"
          render={({ field: f }) => (
            <FormItem>
              <FormLabel required>{t('shop.address.zone')}</FormLabel>
              <Select value={f.value || undefined} onValueChange={f.onChange}>
                <FormControl>
                  <SelectTrigger className={field}>
                    <SelectValue placeholder={t('shop.address.zonePlaceholder')} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {zones.data?.map((z) => (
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
            name="building"
            render={({ field: f }) => (
              <FormItem>
                <FormLabel required>{t('shop.address.building')}</FormLabel>
                <FormControl>
                  <Input {...f} className={field} autoComplete="address-line1" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="apartment"
            render={({ field: f }) => (
              <FormItem>
                <FormLabel required>{t('shop.address.apartment')}</FormLabel>
                <FormControl>
                  <Input {...f} className={field} autoComplete="address-line2" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="street"
          render={({ field: f }) => (
            <FormItem>
              <FormLabel>{t('shop.address.street')}</FormLabel>
              <FormControl>
                <Input {...f} className={field} autoComplete="street-address" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="landmark"
          render={({ field: f }) => (
            <FormItem>
              <FormLabel>{t('shop.address.landmark')}</FormLabel>
              <FormControl>
                <Input
                  {...f}
                  className={field}
                  placeholder={t('shop.address.landmarkPlaceholder')}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <MapPicker
          lat={form.watch('lat')}
          lng={form.watch('lng')}
          onChange={({ lat, lng }) => {
            form.setValue('lat', lat, { shouldDirty: true })
            form.setValue('lng', lng, { shouldDirty: true })
          }}
        />
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <Checkbox checked={makeDefault} onCheckedChange={(v) => setMakeDefault(v === true)} />
          {t('shop.address.setAsDefault')}
        </label>
        <Button type="submit" size="xl" className="w-full" loading={save.isPending}>
          {t('shop.address.save')}
        </Button>
      </form>
    </Form>
  )
}
