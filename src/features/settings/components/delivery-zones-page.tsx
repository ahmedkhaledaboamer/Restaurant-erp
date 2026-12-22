import { zodResolver } from '@hookform/resolvers/zod'
import { Clock, MapPinned, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { type Resolver, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
import { Skeleton } from '@/components/ui/skeleton'
import type { DeliveryZone } from '@/features/customer-menu/schemas/menu.schema'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { useBranchOptions } from '../api/use-settings'
import { useDeleteZone, useSaveZone, useZonesAdmin } from '../api/use-system-config'
import {
  type ZoneFormInput,
  zoneFormSchema,
  type ZoneFormValues,
} from '../schemas/system-config.schema'

const toForm = (zone: DeliveryZone | null, branchId: string): ZoneFormInput => ({
  nameEn: zone?.nameEn ?? '',
  nameAr: zone?.nameAr ?? '',
  branchId: zone?.branchId ?? branchId,
  fee: zone?.fee ?? 10,
  minOrder: zone?.minOrder ?? 40,
  freeDeliveryOver: zone?.freeDeliveryOver ?? '',
  etaMin: zone?.etaMinutes[0] ?? 25,
  etaMax: zone?.etaMinutes[1] ?? 40,
})

/** Stable pseudo-position of a zone on the placeholder map. */
function pinFor(id: string) {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return { x: 12 + (h % 76), y: 14 + ((h >>> 8) % 68) }
}

function ZoneMap({ zones }: { zones: DeliveryZone[] }) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  return (
    <div
      className="relative h-56 overflow-hidden rounded-xl border bg-[radial-gradient(circle_at_1px_1px,hsl(var(--border))_1px,transparent_0)] bg-[length:18px_18px] sm:h-64"
      role="img"
      aria-label={t('settings.zones.mapLabel', { count: zones.length })}
    >
      <div className="absolute inset-x-[8%] top-[46%] h-2 -rotate-6 rounded-full bg-primary/10" />
      <div className="absolute inset-y-[10%] start-[38%] w-2 rotate-12 rounded-full bg-primary/10" />
      {zones.map((zone) => {
        const pin = pinFor(zone.id)
        return (
          <div
            key={zone.id}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
            style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
          >
            <span className="grid size-12 place-items-center rounded-full bg-primary/15 ring-1 ring-primary/30">
              <MapPinned className="size-4 text-primary" aria-hidden />
            </span>
            <span className="max-w-28 truncate rounded-md bg-background/90 px-1.5 py-0.5 text-[11px] font-medium shadow-soft">
              {localized(zone)}
            </span>
          </div>
        )
      })}
      <p className="absolute bottom-2 start-2 rounded-md bg-background/90 px-2 py-1 text-xs text-muted-foreground shadow-soft">
        {t('settings.zones.mapPlaceholder')}
      </p>
    </div>
  )
}

function ZoneSheet({
  open,
  zone,
  onOpenChange,
}: {
  open: boolean
  zone: DeliveryZone | null
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const confirm = useConfirm()
  const branches = useBranchOptions()
  const save = useSaveZone()
  const defaultBranch = branches.data?.[0]?.id ?? ''
  const form = useForm<ZoneFormInput, unknown, ZoneFormValues>({
    resolver: zodResolver(zoneFormSchema) as Resolver<ZoneFormInput, unknown, ZoneFormValues>,
    defaultValues: toForm(zone, defaultBranch),
  })
  useEffect(() => {
    if (open) form.reset(toForm(zone, defaultBranch))
  }, [open, zone, defaultBranch, form])

  const requestClose = async () => {
    if (
      form.formState.isDirty &&
      !(await confirm({
        title: t('common.discardTitle'),
        description: t('common.discardDescription'),
        confirmLabel: t('common.discard'),
        destructive: true,
      }))
    )
      return
    onOpenChange(false)
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: zone?.id, values })
      onOpenChange(false)
    } catch (error) {
      applyFieldErrors(error, form.setError)
    }
  })

  const numberField = (
    name: 'fee' | 'minOrder' | 'freeDeliveryOver' | 'etaMin' | 'etaMax',
    unit: string,
    hint?: string,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel required={name !== 'freeDeliveryOver'}>
            {t(`settings.zones.fields.${name}`)}
          </FormLabel>
          <FormControl>
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              className="num"
              trailing={<span className="me-2 text-xs text-muted-foreground">{unit}</span>}
              {...field}
              value={field.value ?? ''}
            />
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : void requestClose())}>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {zone ? t('settings.zones.editTitle') : t('settings.zones.createTitle')}
          </SheetTitle>
          <SheetDescription>{t('settings.zones.formDescription')}</SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form
            onSubmit={(e) => void onSubmit(e)}
            className="flex min-h-0 flex-1 flex-col"
            noValidate
          >
            <SheetBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="nameEn"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required>{t('settings.zones.fields.nameEn')}</FormLabel>
                      <FormControl>
                        <Input dir="ltr" lang="en" {...field} />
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
                      <FormLabel required>{t('settings.zones.fields.nameAr')}</FormLabel>
                      <FormControl>
                        <Input dir="rtl" lang="ar" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="branchId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>{t('settings.zones.fields.branch')}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t('settings.zones.fields.branch')} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(branches.data ?? []).map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {localized(b)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>{t('settings.zones.fields.branchHint')}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                {numberField('fee', t('settings.zones.aed'))}
                {numberField('minOrder', t('settings.zones.aed'))}
              </div>
              {numberField(
                'freeDeliveryOver',
                t('settings.zones.aed'),
                t('settings.zones.fields.freeDeliveryOverHint'),
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {numberField('etaMin', t('settings.zones.minutes'))}
                {numberField('etaMax', t('settings.zones.minutes'))}
              </div>
            </SheetBody>
            <SheetFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => void requestClose()}
                disabled={save.isPending}
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={save.isPending}>
                {zone ? t('common.saveChanges') : t('settings.zones.create')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}

export function DeliveryZonesPage() {
  const { t } = useTranslation()
  const { currency, localized, number } = useLocale()
  const canEdit = usePermission('settings.edit')
  const zones = useZonesAdmin()
  const branches = useBranchOptions()
  const remove = useDeleteZone()
  const confirm = useConfirm()
  const [editing, setEditing] = useState<{ zone: DeliveryZone | null } | null>(null)
  useCreateIntent(() => setEditing({ zone: null }), canEdit && zones.isSuccess)

  const branchName = (id: string) => {
    const b = branches.data?.find((x) => x.id === id)
    return b ? localized(b) : id
  }

  const onDelete = async (zone: DeliveryZone) => {
    const ok = await confirm({
      title: t('settings.zones.deleteTitle', { name: localized(zone) }),
      description: t('settings.zones.deleteDescription'),
      confirmLabel: t('common.delete'),
      destructive: true,
    })
    if (ok) remove.mutate(zone.id)
  }

  if (zones.isPending)
    return (
      <div className="space-y-4" aria-busy>
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
    )
  if (zones.isError)
    return (
      <ErrorState
        error={zones.error}
        onRetry={() => void zones.refetch()}
        retrying={zones.isRefetching}
      />
    )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold">{t('settings.zones.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('settings.zones.description')}</p>
        </div>
        {canEdit && (
          <Button onClick={() => setEditing({ zone: null })}>
            <Plus />
            {t('settings.zones.add')}
          </Button>
        )}
      </div>

      <ZoneMap zones={zones.data} />

      {zones.data.length === 0 ? (
        <EmptyState
          icon={MapPinned}
          title={t('settings.zones.emptyTitle')}
          description={t('settings.zones.emptyDescription')}
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {zones.data.map((zone) => (
            <li key={zone.id}>
              <Card className="h-full">
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{localized(zone)}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {branchName(zone.branchId)}
                      </p>
                    </div>
                    {canEdit && (
                      <div className="flex shrink-0 gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-9"
                          onClick={() => setEditing({ zone })}
                          aria-label={t('settings.zones.editNamed', { name: localized(zone) })}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-9 text-destructive hover:text-destructive"
                          onClick={() => void onDelete(zone)}
                          aria-label={t('settings.zones.deleteNamed', { name: localized(zone) })}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    )}
                  </div>
                  <dl className="grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t('settings.zones.fields.fee')}
                      </dt>
                      <dd className="num font-medium">
                        {zone.fee === 0 ? t('settings.zones.free') : currency(zone.fee)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t('settings.zones.fields.minOrder')}
                      </dt>
                      <dd className="num font-medium">{currency(zone.minOrder)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">{t('settings.zones.eta')}</dt>
                      <dd className="num flex items-center gap-1 font-medium">
                        <Clock className="size-3.5 text-muted-foreground" aria-hidden />
                        {t('settings.zones.etaRange', {
                          min: number(zone.etaMinutes[0]),
                          max: number(zone.etaMinutes[1]),
                        })}
                      </dd>
                    </div>
                  </dl>
                  {zone.freeDeliveryOver != null && (
                    <Badge variant="success">
                      {t('settings.zones.freeOver', { amount: currency(zone.freeDeliveryOver) })}
                    </Badge>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <ZoneSheet
        open={editing !== null}
        zone={editing?.zone ?? null}
        onOpenChange={(open) => !open && setEditing(null)}
      />
    </div>
  )
}
