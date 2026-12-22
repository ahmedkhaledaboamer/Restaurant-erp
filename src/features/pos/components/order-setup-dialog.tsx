import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { opsKeys } from '@/features/orders/api/ops-keys'
import { notifyError, useDrivers } from '@/features/orders/api/use-ops'
import { useOpsBranchId } from '@/features/orders/api/use-ops-branch'
import { ORDER_TYPE_ICON } from '@/features/orders/components/order-badges'
import { Stepper } from '@/features/orders/components/num-pad'
import type { CustomerLookup } from '@/features/orders/schemas/ops.schema'
import {
  AGGREGATORS,
  type Aggregator,
  type OrderAddress,
  type PosOrderType,
} from '@/features/orders/schemas/order.schema'
import { TablePicker } from '@/features/tables/components/table-picker'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { isApiError, opsApi } from '@/services/api'
import type { OrderSetup } from '../lib/pos-state'
import { usePos } from './pos-context'

export const POS_TYPES: PosOrderType[] = ['dine_in', 'takeaway', 'delivery', 'aggregator']

const toE164 = (local: string) => {
  const digits = local
    .replace(/[\s-]/g, '')
    .replace(/^\+?971/, '')
    .replace(/^0/, '')
  return digits ? `+971${digits}` : ''
}
const toLocal = (phone: string | undefined) => (phone ?? '').replace(/^\+971/, '')

const deliverySchema = z.object({
  phone: z.string().regex(/^\+9715\d{8}$/, 'validation.uaeMobile'),
  name: z.string().trim().min(2, 'validation.minChars2'),
  zoneId: z.string().min(1, 'validation.zoneRequired'),
  building: z.string().trim().min(1, 'validation.required'),
})
const aggregatorSchema = z.object({ ref: z.string().trim().min(1, 'validation.required') })

/** Order type and its details: table & guests, customer, delivery address & driver, platform & reference. */
export function OrderSetupDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const qc = useQueryClient()
  const { state, dispatch, saved, menu, canPay, openOrder } = usePos()
  const branchId = useOpsBranchId()
  const drivers = useDrivers()
  const [draft, setDraft] = useState<OrderSetup>(state.setup)
  const [phone, setPhone] = useState(toLocal(state.setup.customer?.phone))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [lookup, setLookup] = useState<CustomerLookup | null>(null)
  const canAggregate = usePermission('pos.pay')
  const set = (patch: Partial<OrderSetup>) => setDraft((d) => ({ ...d, ...patch }))
  const address: OrderAddress = draft.address ?? {
    zoneId: '',
    building: '',
    apartment: '',
    street: '',
    landmark: '',
    lat: null,
    lng: null,
    label: '',
  }
  const setAddress = (patch: Partial<OrderAddress>) => set({ address: { ...address, ...patch } })
  const zones = menu.zones.filter((z) => !branchId || z.branchId === branchId)

  const find = useMutation({
    mutationFn: () => opsApi.lookupCustomer(toE164(phone)),
    onSuccess: (found) => {
      setLookup(found)
      set({ customer: { id: found.id, name: found.name, phone: found.phone } })
      const first = found.addresses[0]
      if (first && draft.type === 'delivery') {
        const { id: _id, ...rest } = first
        set({
          customer: { id: found.id, name: found.name, phone: found.phone },
          address: { ...rest },
        })
      }
    },
    onError: (e) => {
      if (isApiError(e) && e.code === 'CUSTOMER_NOT_FOUND') toast.info(t('pos.setup.newCustomer'))
      else toast.error(getErrorMessage(e))
    },
  })

  const update = useMutation({
    mutationFn: async () => {
      if (!saved) return null
      const order = await opsApi.updateOrder(saved.id, {
        guests: draft.guests,
        notes: draft.notes,
        customer: draft.customer,
        address: draft.type === 'delivery' ? draft.address : saved.address,
        aggregatorRef: draft.aggregatorRef || null,
      })
      if (draft.type === 'delivery' && draft.driverId !== (saved.delivery?.driverId ?? null))
        return opsApi.assignDriver(saved.id, draft.driverId)
      return order
    },
    onSuccess: (order) => {
      if (order) qc.setQueryData(opsKeys.order(order.id), order)
      void qc.invalidateQueries({ queryKey: opsKeys.live() })
    },
    onError: notifyError,
  })

  const apply = async () => {
    const customerPhone = toE164(phone)
    const customer =
      draft.customer?.name || customerPhone
        ? {
            id: draft.customer?.id ?? null,
            name: draft.customer?.name?.trim() ?? '',
            phone: customerPhone,
          }
        : null
    const next: OrderSetup = {
      ...draft,
      customer,
      source:
        draft.type === 'aggregator'
          ? draft.source
          : draft.type === 'delivery'
            ? 'phone'
            : canPay
              ? 'pos'
              : 'waiter',
      address: draft.type === 'delivery' ? address : null,
    }
    const fieldErrors: Record<string, string> = {}
    if (next.type === 'dine_in' && !next.tableId) fieldErrors.tableId = 'validation.tableRequired'
    if (next.type === 'delivery') {
      const r = deliverySchema.safeParse({
        phone: customerPhone,
        name: customer?.name ?? '',
        zoneId: address.zoneId,
        building: address.building,
      })
      if (!r.success)
        for (const issue of r.error.issues) fieldErrors[String(issue.path[0])] = issue.message
    }
    if (next.type === 'aggregator') {
      const r = aggregatorSchema.safeParse({ ref: next.aggregatorRef })
      if (!r.success) fieldErrors.ref = r.error.issues[0]!.message
    }
    setErrors(fieldErrors)
    if (Object.keys(fieldErrors).length) return
    if (saved) await update.mutateAsync()
    dispatch({ type: 'setup', patch: next })
    onClose()
  }

  const err = (key: string) =>
    errors[key] ? (
      <p className="text-sm font-medium text-destructive" role="alert">
        {t(errors[key]!)}
      </p>
    ) : null

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-3xl flex-col gap-0 p-0">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>{t('pos.setup.title')}</DialogTitle>
          <DialogDescription>
            {saved
              ? t('pos.setup.savedHint', { number: saved.number })
              : t('pos.setup.description')}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            role="radiogroup"
            aria-label={t('pos.setup.type')}
          >
            {POS_TYPES.filter(
              (type) => canAggregate || type === 'dine_in' || type === 'takeaway',
            ).map((type) => {
              const Icon = ORDER_TYPE_ICON[type]
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={draft.type === type}
                  disabled={Boolean(saved) && draft.type !== type}
                  onClick={() => {
                    set({ type, source: type === 'aggregator' ? 'talabat' : 'pos' })
                    setErrors({})
                  }}
                  className={cn(
                    'flex min-h-14 items-center justify-center gap-2 rounded-xl border font-semibold transition disabled:opacity-40',
                    draft.type === type ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
                  )}
                >
                  <Icon className="size-5" />
                  {t(`ops.type.${type}`)}
                </button>
              )
            })}
          </div>

          {draft.type === 'dine_in' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>{t('pos.setup.guests')}</Label>
                <Stepper
                  value={draft.guests}
                  onChange={(g) => set({ guests: g })}
                  max={40}
                  label={t('pos.setup.guests')}
                />
              </div>
              {saved ? (
                <p className="rounded-xl bg-muted/60 p-3 text-sm">
                  {t('pos.setup.tableLocked', { table: draft.tableNumber })}
                </p>
              ) : (
                <>
                  <Label>{t('pos.setup.table')}</Label>
                  <TablePicker
                    value={draft.tableId}
                    isDisabled={(tb) => tb.status === 'needsCleaning'}
                    onPick={(tb) => {
                      // A seated table: continue its order instead of starting another
                      if (tb.orderIds.length > 0) {
                        onClose()
                        openOrder(tb.orderIds[0]!)
                        return
                      }
                      set({
                        tableId: tb.id,
                        tableNumber: tb.number,
                        guests: Math.max(draft.guests, 1),
                      })
                    }}
                  />
                  {err('tableId')}
                </>
              )}
            </div>
          )}

          {draft.type === 'aggregator' && (
            <div className="space-y-3">
              <Label>{t('pos.setup.platform')}</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {AGGREGATORS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    disabled={Boolean(saved)}
                    onClick={() => set({ source: a as Aggregator })}
                    className={cn(
                      'min-h-12 rounded-xl border font-semibold',
                      draft.source === a ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
                    )}
                  >
                    {t(`ops.source.${a}`)}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="agg-ref">{t('pos.setup.reference')}</Label>
                <Input
                  id="agg-ref"
                  value={draft.aggregatorRef}
                  onChange={(e) => set({ aggregatorRef: e.target.value.toUpperCase() })}
                  className="h-12"
                  placeholder="TB-123456"
                  aria-invalid={Boolean(errors.ref)}
                />
                {err('ref')}
              </div>
            </div>
          )}

          {(draft.type === 'takeaway' ||
            draft.type === 'delivery' ||
            draft.type === 'aggregator') && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cust-phone">{t('pos.setup.phone')}</Label>
                <div className="flex gap-2">
                  <div
                    className="flex h-12 flex-1 items-center rounded-lg border bg-card ps-3"
                    dir="ltr"
                  >
                    <span className="text-sm text-muted-foreground">+971</span>
                    <input
                      id="cust-phone"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/[^\d\s]/g, ''))}
                      className="h-full min-w-0 flex-1 bg-transparent px-2 outline-none"
                      placeholder="5X XXX XXXX"
                      aria-invalid={Boolean(errors.phone)}
                    />
                  </div>
                  <Button
                    variant="outline"
                    className="h-12"
                    onClick={() => find.mutate()}
                    loading={find.isPending}
                    disabled={phone.replace(/\D/g, '').length < 9}
                  >
                    <Search />
                    {t('pos.setup.lookup')}
                  </Button>
                </div>
                {err('phone')}
                {lookup && (
                  <p className="text-xs text-success">
                    {t('pos.setup.found', { count: lookup.ordersCount, name: lookup.name })}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-name">{t('pos.setup.name')}</Label>
                <Input
                  id="cust-name"
                  value={draft.customer?.name ?? ''}
                  onChange={(e) =>
                    set({
                      customer: {
                        id: draft.customer?.id ?? null,
                        name: e.target.value,
                        phone: draft.customer?.phone ?? '',
                      },
                    })
                  }
                  className="h-12"
                  aria-invalid={Boolean(errors.name)}
                />
                {err('name')}
              </div>
            </div>
          )}

          {draft.type === 'delivery' && (
            <div className="space-y-3">
              {lookup && lookup.addresses.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {lookup.addresses.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        const { id: _id, ...rest } = a
                        set({ address: rest })
                      }}
                      className="min-h-11 rounded-xl border bg-card px-3 text-sm"
                    >
                      {a.label || a.building}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{t('pos.setup.zone')}</Label>
                  <Select value={address.zoneId} onValueChange={(zoneId) => setAddress({ zoneId })}>
                    <SelectTrigger className="h-12" aria-invalid={Boolean(errors.zoneId)}>
                      <SelectValue placeholder={t('pos.setup.zonePlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {zones.map((z) => (
                        <SelectItem key={z.id} value={z.id}>
                          {localized(z)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {err('zoneId')}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="addr-building">{t('pos.setup.building')}</Label>
                  <Input
                    id="addr-building"
                    value={address.building}
                    onChange={(e) => setAddress({ building: e.target.value })}
                    className="h-12"
                    aria-invalid={Boolean(errors.building)}
                  />
                  {err('building')}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="addr-apt">{t('pos.setup.apartment')}</Label>
                  <Input
                    id="addr-apt"
                    value={address.apartment}
                    onChange={(e) => setAddress({ apartment: e.target.value })}
                    className="h-12"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="addr-street">{t('pos.setup.street')}</Label>
                  <Input
                    id="addr-street"
                    value={address.street}
                    onChange={(e) => setAddress({ street: e.target.value })}
                    className="h-12"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>{t('pos.setup.driver')}</Label>
                <Select
                  value={draft.driverId ?? 'none'}
                  onValueChange={(v) => set({ driverId: v === 'none' ? null : v })}
                >
                  <SelectTrigger className="h-12">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t('pos.setup.noDriver')}</SelectItem>
                    {(drivers.data ?? []).map((d) => (
                      <SelectItem key={d.id} value={d.id} disabled={d.status === 'offline'}>
                        {d.name} · {t(`orders.delivery.driverStatus.${d.status}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="order-notes">{t('pos.setup.notes')}</Label>
            <Textarea
              id="order-notes"
              value={draft.notes}
              onChange={(e) => set({ notes: e.target.value })}
              maxLength={200}
              placeholder={t('pos.setup.notesPlaceholder')}
            />
          </div>
        </div>
        <DialogFooter className="border-t px-6 py-4">
          <Button variant="outline" size="xl" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            size="xl"
            onClick={() => void apply()}
            loading={update.isPending}
            data-testid="setup-apply"
          >
            {t('pos.setup.apply')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
