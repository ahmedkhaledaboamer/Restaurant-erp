import { zodResolver } from '@hookform/resolvers/zod'
import { Check, MessageCircle, MessageSquareText, Sparkles } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
import { Skeleton } from '@/components/ui/skeleton'
import {
  SectionTitle,
  SelectField,
  TextAreaField,
  TextField,
} from '@/features/employees/components/form-fields'
import { useBranchNames } from '@/features/employees/components/people-shared'
import { fromMinutesOfDay, toMinutesOfDay } from '@/features/scheduling/lib/dates'
import { useRestaurantProfile } from '@/features/settings/api/use-settings'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { isApiError } from '@/services/api'
import {
  useCreateReservation,
  useSendReservationMessage,
  useTableSuggestions,
  useUpdateReservation,
} from '../api/use-reservations'
import {
  MESSAGE_CHANNELS,
  MESSAGE_TEMPLATES,
  type MessageChannel,
  type MessageTemplate,
  OCCASIONS,
  RESERVATION_SOURCES,
  RESERVATION_STATUSES,
  type Reservation,
  type ReservationFormValues,
  type ReservationPayload,
  reservationFormSchema,
} from '../schemas/reservation.schema'

export const OPEN_MIN = 11 * 60
export const CLOSE_MIN = 24 * 60
const SLOTS = Array.from({ length: (CLOSE_MIN - OPEN_MIN) / 15 }, (_, i) =>
  fromMinutesOfDay(OPEN_MIN + i * 15),
)
const DURATIONS = [60, 90, 120, 150, 180, 240]

export interface ReservationDraft {
  branchId: string
  date: string
  time?: string
  tableIds?: string[]
}

const toValues = (r: Reservation | null, draft: ReservationDraft): ReservationFormValues => ({
  branchId: r?.branchId ?? draft.branchId,
  customerId: r?.customerId ?? null,
  name: r?.name ?? '',
  phone: r?.phone.replace(/^\+971/, '') ?? '',
  partySize: r?.partySize ?? 2,
  date: r?.date ?? draft.date,
  time: r?.time ?? draft.time ?? '19:00',
  durationMinutes: r?.durationMinutes ?? 90,
  tableIds: r?.tableIds ?? draft.tableIds ?? [],
  occasion: r?.occasion ?? 'none',
  notes: r?.notes ?? '',
  depositAmount: r?.deposit.amount ?? 0,
  source: r?.source ?? 'phone',
  status: r?.status ?? 'confirmed',
})

/** The message a guest receives (the WhatsApp / SMS integration itself is a placeholder). */
export function useMessageText() {
  const { t } = useTranslation()
  const locale = useLocale()
  const profile = useRestaurantProfile()
  return (r: Reservation, template: MessageTemplate) =>
    t(`crm.reservations.templates.${template}`, {
      name: r.name.split(' ')[0],
      restaurant: profile.data
        ? locale.pick(profile.data.nameEn, profile.data.nameAr)
        : 'Apex Aora',
      date: locale.date(`${r.date}T12:00:00Z`),
      time: r.time,
      guests: r.partySize,
      code: r.code,
    })
}

export function MessageMenu({
  reservation,
  size = 'sm',
}: {
  reservation: Reservation
  size?: 'sm' | 'icon-sm'
}) {
  const { t } = useTranslation()
  const send = useSendReservationMessage()
  const text = useMessageText()
  const go = (channel: MessageChannel, template: MessageTemplate) => {
    send.mutate({ id: reservation.id, channel, template })
    if (channel === 'whatsapp')
      window.open(
        `https://wa.me/${reservation.phone.replace(/\D/g, '')}?text=${encodeURIComponent(text(reservation, template))}`,
        '_blank',
        'noopener',
      )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={size}
          aria-label={t('crm.reservations.sendMessage')}
        >
          <MessageCircle />
          {size === 'sm' && t('crm.reservations.sendMessage')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {MESSAGE_CHANNELS.map((channel, i) => (
          <div key={channel}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="flex items-center gap-2 text-xs">
              {channel === 'whatsapp' ? (
                <MessageCircle className="size-3.5" />
              ) : (
                <MessageSquareText className="size-3.5" />
              )}
              {t(`crm.reservations.channels.${channel}`)}
            </DropdownMenuLabel>
            {MESSAGE_TEMPLATES.map((template) => (
              <DropdownMenuItem key={template} onSelect={() => go(channel, template)}>
                {t(`crm.reservations.templateNames.${template}`)}
              </DropdownMenuItem>
            ))}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function ReservationFormDrawer({
  open,
  onOpenChange,
  reservation,
  draft,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  reservation: Reservation | null
  draft: ReservationDraft
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const can = usePermissions()
  const { branches } = useBranchNames()
  const create = useCreateReservation()
  const update = useUpdateReservation()
  const text = useMessageText()
  const form = useForm<ReservationFormValues, unknown, ReservationPayload>({
    resolver: zodResolver(reservationFormSchema),
    defaultValues: toValues(reservation, draft),
  })
  useEffect(() => {
    if (open) form.reset(toValues(reservation, draft))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reservation])

  const branchId = form.watch('branchId')
  const date = form.watch('date')
  const time = form.watch('time')
  const duration = Number(form.watch('durationMinutes')) || 90
  const partySize = Number(form.watch('partySize')) || 0
  const tableIds = form.watch('tableIds')
  const ready = open && Boolean(branchId && date && time && partySize > 0)
  const suggestions = useTableSuggestions(
    { branchId, date, time, duration, partySize, exceptId: reservation?.id },
    ready,
  )
  const endTime = fromMinutesOfDay(toMinutesOfDay(time || '00:00') + duration)
  const timeOptions = useMemo(
    () => (time && !SLOTS.includes(time) ? [...SLOTS, time].sort() : SLOTS),
    [time],
  )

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
      if (reservation) await update.mutateAsync({ id: reservation.id, payload })
      else await create.mutateAsync(payload)
      onOpenChange(false)
    } catch (error) {
      if (isApiError(error) && error.fieldErrors)
        for (const [field, message] of Object.entries(error.fieldErrors))
          form.setError(field as keyof ReservationFormValues, { message })
    }
  })

  const toggleTable = (id: string) =>
    form.setValue(
      'tableIds',
      tableIds.includes(id) ? tableIds.filter((x) => x !== id) : [...tableIds, id],
      { shouldDirty: true },
    )

  const editable = reservation ? can('reservations.edit') : can('reservations.create')

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : void requestClose())}>
      <SheetContent className="sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {reservation
              ? t('crm.reservations.editTitle', { code: reservation.code })
              : t('crm.reservations.createTitle')}
          </SheetTitle>
          <SheetDescription>{t('crm.reservations.formDescription')}</SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form
            onSubmit={(e) => void onSubmit(e)}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
          >
            <SheetBody>
              <fieldset disabled={!editable} className="space-y-6">
                <section className="space-y-4">
                  <SectionTitle>{t('crm.reservations.guest')}</SectionTitle>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      control={form.control}
                      name="name"
                      label={t('crm.fields.name')}
                      required
                    />
                    <TextField
                      control={form.control}
                      name="phone"
                      label={t('crm.fields.phone')}
                      prefix="+971"
                      inputMode="tel"
                      dir="ltr"
                      required
                    />
                    <TextField
                      control={form.control}
                      name="partySize"
                      label={t('crm.reservations.partySize')}
                      type="number"
                      inputMode="numeric"
                      required
                    />
                    <SelectField
                      control={form.control}
                      name="occasion"
                      label={t('crm.reservations.occasion')}
                      options={OCCASIONS.map((o) => ({
                        value: o,
                        label: t(`crm.reservations.occasions.${o}`),
                      }))}
                    />
                  </div>
                </section>
                <section className="space-y-4">
                  <SectionTitle>{t('crm.reservations.when')}</SectionTitle>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <SelectField
                      control={form.control}
                      name="branchId"
                      label={t('hr.common.branch')}
                      options={branches.map((b) => ({ value: b.id, label: locale.localized(b) }))}
                      onValueChange={() => form.setValue('tableIds', [])}
                    />
                    <TextField
                      control={form.control}
                      name="date"
                      label={t('crm.reservations.date')}
                      type="date"
                      required
                    />
                    <SelectField
                      control={form.control}
                      name="time"
                      label={t('crm.reservations.time')}
                      options={timeOptions.map((s) => ({ value: s, label: s }))}
                    />
                    <FormField
                      control={form.control}
                      name="durationMinutes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t('crm.reservations.duration')}</FormLabel>
                          <div className="flex flex-wrap gap-1.5">
                            {DURATIONS.map((d) => (
                              <Button
                                key={d}
                                type="button"
                                size="sm"
                                variant={Number(field.value) === d ? 'default' : 'outline'}
                                onClick={() => field.onChange(d)}
                                className="num h-8 px-2.5"
                              >
                                {d / 60}h
                              </Button>
                            ))}
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </section>
                <section className="space-y-3" aria-live="polite">
                  <div className="flex items-center justify-between">
                    <SectionTitle>{t('crm.reservations.tables')}</SectionTitle>
                    <span className="num text-xs text-muted-foreground">
                      {time} – {endTime}
                    </span>
                  </div>
                  {!ready ? (
                    <p className="text-sm text-muted-foreground">
                      {t('crm.reservations.fillToSuggest')}
                    </p>
                  ) : suggestions.isPending ? (
                    <div className="flex gap-2">
                      {Array.from({ length: 4 }, (_, i) => (
                        <Skeleton key={i} className="h-14 w-20" />
                      ))}
                    </div>
                  ) : (
                    <>
                      {(suggestions.data ?? []).length === 0 && tableIds.length === 0 ? (
                        <p className="rounded-md border border-warning/30 bg-warning/10 p-2 text-sm">
                          {t('crm.reservations.noTables')}
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {[
                            ...(reservation?.tableIds ?? [])
                              .filter((id) => !(suggestions.data ?? []).some((s) => s.id === id))
                              .map((id) => ({
                                id,
                                number:
                                  reservation!.tableNumbers[reservation!.tableIds.indexOf(id)] ?? 0,
                                seats: 0,
                                fit: -1,
                                areaNameEn: '',
                                areaNameAr: '',
                              })),
                            ...(suggestions.data ?? []),
                          ].map((s, i) => {
                            const selected = tableIds.includes(s.id)
                            return (
                              <button
                                key={s.id}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => toggleTable(s.id)}
                                className={cn(
                                  'relative min-w-20 rounded-lg border px-3 py-2 text-start text-sm transition-colors',
                                  selected ? 'border-primary bg-primary/10' : 'hover:bg-accent',
                                )}
                              >
                                {selected && (
                                  <Check className="absolute end-1.5 top-1.5 size-3.5 text-primary" />
                                )}
                                <div className="num font-semibold">
                                  {t('crm.reservations.table', { number: s.number })}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {s.seats
                                    ? t('crm.reservations.seats', { count: s.seats })
                                    : t('crm.reservations.current')}
                                  {s.areaNameEn && ` · ${locale.pick(s.areaNameEn, s.areaNameAr)}`}
                                </div>
                                {i === 0 && s.fit >= 0 && !reservation && (
                                  <Badge variant="brand" className="mt-1 px-1.5 py-0 text-[10px]">
                                    <Sparkles className="size-2.5" />
                                    {t('crm.reservations.bestFit')}
                                  </Badge>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {tableIds.length
                          ? t('crm.reservations.tablesChosen', { count: tableIds.length })
                          : t('crm.reservations.autoAssign')}
                      </p>
                    </>
                  )}
                </section>
                <section className="space-y-4">
                  <SectionTitle>{t('crm.reservations.details')}</SectionTitle>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <SelectField
                      control={form.control}
                      name="status"
                      label={t('crm.fields.status')}
                      options={RESERVATION_STATUSES.map((s) => ({
                        value: s,
                        label: t(`crm.reservations.status.${s}`),
                      }))}
                    />
                    <SelectField
                      control={form.control}
                      name="source"
                      label={t('crm.reservations.source')}
                      options={RESERVATION_SOURCES.map((s) => ({
                        value: s,
                        label: t(`crm.reservations.sources.${s}`),
                      }))}
                    />
                    <TextField
                      control={form.control}
                      name="depositAmount"
                      label={t('crm.reservations.deposit')}
                      type="number"
                      inputMode="decimal"
                      prefix="AED"
                    />
                  </div>
                  <TextAreaField
                    control={form.control}
                    name="notes"
                    label={t('crm.reservations.notes')}
                    rows={2}
                  />
                </section>
              </fieldset>
              {reservation && (
                <section className="mt-6 space-y-3 border-t pt-4">
                  <div className="flex items-center justify-between">
                    <SectionTitle>{t('crm.reservations.messages')}</SectionTitle>
                    <MessageMenu reservation={reservation} />
                  </div>
                  <p className="rounded-md bg-muted p-3 text-xs leading-relaxed">
                    {text(reservation, 'confirmation')}
                  </p>
                  {reservation.messages.length > 0 && (
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      {reservation.messages.map((m, i) => (
                        <li key={i}>
                          {t(`crm.reservations.channels.${m.channel}`)} ·{' '}
                          {t(`crm.reservations.templateNames.${m.template}`)} ·{' '}
                          {locale.dateTime(m.at)} · {m.by}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => void requestClose()}>
                {t('common.cancel')}
              </Button>
              {editable && (
                <Button type="submit" loading={create.isPending || update.isPending}>
                  {reservation ? t('common.saveChanges') : t('crm.reservations.create')}
                </Button>
              )}
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
