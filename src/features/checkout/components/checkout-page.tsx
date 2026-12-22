import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { AnimatePresence, m } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Store,
  UtensilsCrossed,
} from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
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
import { Skeleton } from '@/components/ui/skeleton'
import { CartSummaryRows } from '@/features/cart/components/cart-summary-rows'
import { useCartSummary } from '@/features/cart/hooks/use-cart-summary'
import {
  branchChanged,
  lineRemoved,
  orderPlaced,
  promoApplied,
  selectOrderContext,
  zoneChanged,
} from '@/features/cart/slice'
import { useAddresses, useSaveAddress } from '@/features/customer-account/api/use-customer'
import { useDeliveryZones, useMenu } from '@/features/customer-menu/api/use-menu'
import { OrderTypeSwitch } from '@/features/customer-menu/components/order-type-switch'
import { useMenuHome } from '@/features/customer-menu/hooks/use-menu-home'
import { restaurantStatus } from '@/features/customer-menu/lib/restaurant-status'
import { useOpenStatusText } from '@/features/customer-menu/components/open-status'
import { usePlaceOrder } from '@/features/order-tracking/api/use-orders'
import type { PlaceOrderRequest } from '@/features/order-tracking/schemas/order.schema'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { useNow } from '@/hooks/use-now'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { isApiError } from '@/services/api'
import { last4 } from '../lib/card'
import { checkoutSchema, type CheckoutValues, NEW_ADDRESS } from '../schemas/checkout.schema'
import { DeliveryAddressSection, shopField } from './delivery-address-section'
import { usePublicConfig } from '@/features/settings/api/use-system-config'
import { paymentMethodsFor, PaymentSection } from './payment-section'
import { SchedulePicker } from './schedule-picker'
import { UnavailableItemsDialog, type UnavailableItem } from './unavailable-items-dialog'

export function CheckoutPage() {
  const { t } = useTranslation()
  const home = useMenuHome()
  const menu = useMenu()
  const zones = useDeliveryZones()
  const summary = useCartSummary()
  useDocumentTitle(t('shop.checkout.title'))

  if (menu.isPending || zones.isPending)
    return (
      <Shell>
        <div className="space-y-4" aria-busy="true">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-2xl" />
          ))}
        </div>
      </Shell>
    )
  if (menu.isError || zones.isError)
    return (
      <Shell>
        <ErrorState
          error={menu.error ?? zones.error}
          onRetry={() => {
            void menu.refetch()
            void zones.refetch()
          }}
        />
      </Shell>
    )
  if (summary.orderable.length === 0)
    return (
      <Shell>
        <EmptyState
          icon={ShoppingBag}
          title={t('shop.checkout.emptyTitle')}
          description={t('shop.checkout.emptyDescription')}
          action={
            <Button asChild size="lg">
              <Link {...home}>{t('shop.cart.browseMenu')}</Link>
            </Button>
          }
        />
      </Shell>
    )

  return <CheckoutForm />
}

function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <BackHeader title={t('shop.checkout.title')} />
      <div className="mt-6">{children}</div>
    </div>
  )
}

function BackHeader({ title }: { title: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-2">
      <Button asChild variant="ghost" size="icon" className="size-11 rounded-full">
        <Link to="/cart" aria-label={t('shop.checkout.backToCart')}>
          <ArrowLeft className="size-5 rtl:rotate-180" />
        </Link>
      </Button>
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
    </div>
  )
}

function Section({
  step,
  title,
  icon,
  children,
}: {
  step: number
  title: string
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={`checkout-step-${step}`}
      className="rounded-2xl border bg-card p-4 shadow-soft sm:p-5"
    >
      <h2 id={`checkout-step-${step}`} className="mb-4 flex items-center gap-2.5 text-lg font-bold">
        <span className="grid size-7 place-items-center rounded-full bg-primary text-sm text-primary-foreground">
          {step}
        </span>
        {title}
        {icon}
      </h2>
      {children}
    </section>
  )
}

/* ─── The form ──────────────────────────────────────────────────────────── */

function CheckoutForm() {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const now = useNow(30_000)
  const context = useAppSelector(selectOrderContext)
  const customer = useAppSelector((s) => s.customer.customer)
  const signedIn = Boolean(customer)
  const { data: menu } = useMenu()
  const { data: zones = [] } = useDeliveryZones()
  const addresses = useAddresses()
  const savedAddresses = useMemo(() => addresses.data ?? [], [addresses.data])
  const { cart, lines, orderable, totals } = useCartSummary()
  const placeOrder = usePlaceOrder()
  const saveAddress = useSaveAddress()
  const [processing, setProcessing] = useState(false)
  const [unavailable, setUnavailable] = useState<UnavailableItem[]>([])
  const wallet = useRef<'apple' | 'google' | null>(null)

  const restaurant = menu!.restaurant
  const orderType = context.orderType
  const status = restaurantStatus(restaurant.openingHours, now)
  const statusText = useOpenStatusText(status, now)
  const branches = restaurant.branches

  const schema = useMemo(
    () => checkoutSchema({ orderType, isWalletPayment: () => wallet.current !== null }),
    [orderType],
  )
  const form = useForm<CheckoutValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      branchId: context.branchId ?? branches[0]?.id ?? null,
      when: context.scheduledFor ? 'scheduled' : 'asap',
      scheduledFor: context.scheduledFor,
      addressId: NEW_ADDRESS,
      address: {
        label: 'home',
        zoneId: context.zoneId ?? '',
        building: '',
        apartment: '',
        street: '',
        landmark: '',
        lat: null,
        lng: null,
      },
      saveAddress: true,
      name: customer?.name ?? '',
      phone: customer?.phone.replace(/^\+971/, '') ?? '',
      paymentMethod: 'cash',
      card: { number: '', expiry: '', cvc: '', holder: '' },
    },
  })

  // Pick the default saved address once the list arrives
  const addressId = form.watch('addressId')
  useEffect(() => {
    if (addressId !== NEW_ADDRESS || !savedAddresses.length || form.formState.isDirty) return
    const preferred = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0]!
    form.setValue('addressId', preferred.id)
  }, [savedAddresses, addressId, form])

  // Keep the delivery zone in the cart context, so fees and minimums follow the address
  const newZoneId = form.watch('address.zoneId')
  const zoneId =
    orderType === 'delivery'
      ? addressId === NEW_ADDRESS
        ? newZoneId || null
        : (savedAddresses.find((a) => a.id === addressId)?.zoneId ?? null)
      : null
  useEffect(() => {
    if (orderType === 'delivery' && zoneId !== context.zoneId) dispatch(zoneChanged(zoneId))
  }, [orderType, zoneId, context.zoneId, dispatch])

  // A payment method that the order type (or the restaurant's settings) doesn't offer falls back
  // to the first one that is
  const method = form.watch('paymentMethod')
  const enabledPayments = usePublicConfig().data?.payments
  useEffect(() => {
    const offered = paymentMethodsFor(orderType, enabledPayments)
    if (offered.length && !offered.includes(method)) form.setValue('paymentMethod', offered[0]!)
  }, [orderType, method, form, enabledPayments])

  const when = form.watch('when')
  const zone = zones.find((z) => z.id === zoneId) ?? null
  const shortfall =
    orderType === 'delivery' && zone && totals.subtotal < zone.minOrder
      ? Math.round((zone.minOrder - totals.subtotal) * 100) / 100
      : 0
  const closedNow = !status.open
  const blockedByHours = closedNow && (orderType === 'dineIn' || when === 'asap')
  const blocked = blockedByHours || shortfall > 0
  const busy = processing || placeOrder.isPending

  const submit = form.handleSubmit(
    async (values) => {
      if (blocked) return
      const address =
        orderType !== 'delivery'
          ? null
          : values.addressId === NEW_ADDRESS
            ? {
                label: values.address.label,
                zoneId: values.address.zoneId,
                building: values.address.building.trim(),
                apartment: values.address.apartment.trim(),
                street: values.address.street.trim(),
                landmark: values.address.landmark.trim(),
                lat: values.address.lat,
                lng: values.address.lng,
              }
            : (() => {
                const {
                  id: _id,
                  isDefault: _d,
                  ...rest
                } = savedAddresses.find((a) => a.id === values.addressId)!
                return rest
              })()

      const payload: PlaceOrderRequest = {
        orderType,
        branchId:
          orderType === 'pickup'
            ? values.branchId!
            : orderType === 'dineIn'
              ? context.table!.branchId
              : (zone?.branchId ?? ''),
        tableToken: orderType === 'dineIn' ? context.table!.token : null,
        scheduledFor:
          orderType !== 'dineIn' && values.when === 'scheduled' ? values.scheduledFor : null,
        address,
        contact:
          orderType === 'dineIn'
            ? { name: customer?.name ?? '', phone: customer?.phone ?? '' }
            : {
                name: values.name.trim(),
                phone: `+971${values.phone.replace(/[\s-]/g, '').replace(/^0/, '')}`,
              },
        paymentMethod: values.paymentMethod,
        cardLast4:
          values.paymentMethod === 'online'
            ? wallet.current
              ? '4242'
              : last4(values.card.number)
            : null,
        lines: orderable.map((l) => ({
          itemId: l.itemId,
          sizeId: l.sizeId,
          modifiers: l.modifiers,
          quantity: l.quantity,
          note: l.note,
        })),
        promoCode: cart.promo && totals.promoStatus === 'applied' ? cart.promo.code : null,
        kitchenNote: cart.kitchenNote,
      }

      if (values.paymentMethod === 'online') {
        // Stand-in for the payment provider's authorisation step
        setProcessing(true)
        await new Promise((resolve) => setTimeout(resolve, 1400))
      }

      placeOrder.mutate(payload, {
        onSuccess: (order) => {
          if (orderType === 'pickup' && values.branchId) dispatch(branchChanged(values.branchId))
          if (signedIn && values.addressId === NEW_ADDRESS && values.saveAddress && address)
            saveAddress.mutate({ payload: address })
          dispatch(orderPlaced())
          void navigate({
            to: '/order/$orderId',
            params: { orderId: order.id },
            search: { placed: true },
            replace: true,
          })
        },
        onError: (error) => handleError(error),
        onSettled: () => {
          setProcessing(false)
          wallet.current = null
        },
      })
    },
    () => {
      wallet.current = null
      // Bring the first invalid field into view
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      )
    },
  )

  const handleError = (error: unknown) => {
    if (!isApiError(error)) return void toast.error(getErrorMessage(error))
    switch (error.code) {
      case 'ITEM_UNAVAILABLE': {
        const problems = (error.details?.items ?? []) as UnavailableItem[]
        setUnavailable(problems)
        return
      }
      case 'PROMO_INVALID':
      case 'PROMO_EXPIRED':
      case 'PROMO_NOT_FOR_ORDER_TYPE':
      case 'PROMO_MIN_ORDER':
      case 'PROMO_MEMBERS_ONLY':
      case 'PROMO_INACTIVE':
      case 'PROMO_USAGE_LIMIT':
      case 'PROMO_CUSTOMER_LIMIT':
      case 'PROMO_NOT_FOR_CHANNEL':
        dispatch(promoApplied(null))
        toast.error(getErrorMessage(error), { description: t('shop.checkout.promoRemoved') })
        return
      case 'INVALID_SLOT':
        form.setError('scheduledFor', { message: 'validation.slotUnavailable' })
        return
      case 'PAYMENT_DECLINED':
        form.setError('card.number', { message: 'validation.cardDeclined' })
        toast.error(getErrorMessage(error))
        return
      case 'VALIDATION_ERROR':
        if (error.fieldErrors)
          for (const [field, message] of Object.entries(error.fieldErrors))
            form.setError(field as 'name' | 'phone', { message })
        else toast.error(getErrorMessage(error))
        return
      default:
        toast.error(getErrorMessage(error))
    }
  }

  const payWithWallet = (kind: 'apple' | 'google') => {
    wallet.current = kind
    void submit()
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <BackHeader title={t('shop.checkout.title')} />
      <Form {...form}>
        <form
          onSubmit={(e) => {
            wallet.current = null
            void submit(e)
          }}
          noValidate
          className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8"
        >
          <div className="min-w-0 space-y-4">
            <Section step={1} title={t('shop.checkout.howTitle')}>
              {orderType === 'dineIn' && context.table ? (
                <div className="flex items-center gap-3 rounded-xl border-2 border-primary/30 bg-primary/5 p-4">
                  <UtensilsCrossed className="size-5 text-primary" aria-hidden />
                  <div className="flex-1">
                    <p className="font-semibold">
                      {t('shop.orderType.table', { number: context.table.number })}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {localized(branches.find((b) => b.id === context.table!.branchId))}
                    </p>
                  </div>
                  <Lock
                    className="size-4 text-muted-foreground"
                    aria-label={t('shop.table.locked')}
                  />
                </div>
              ) : (
                <OrderTypeSwitch className="sm:w-full" />
              )}

              {orderType === 'pickup' && (
                <FormField
                  control={form.control}
                  name="branchId"
                  render={({ field }) => (
                    <FormItem className="mt-5">
                      <FormLabel>{t('shop.checkout.branch')}</FormLabel>
                      <RadioGroup
                        value={field.value ?? undefined}
                        onValueChange={field.onChange}
                        className="sm:grid-cols-2"
                      >
                        {branches.map((b) => (
                          <RadioCard
                            key={b.id}
                            value={b.id}
                            className="flex-row items-start gap-3 p-4"
                          >
                            <Store
                              className="mt-0.5 size-5 shrink-0 text-muted-foreground"
                              aria-hidden
                            />
                            <span className="min-w-0">
                              <span className="block font-medium">{localized(b)}</span>
                              <span className="block text-sm text-muted-foreground">
                                {b.address}
                              </span>
                            </span>
                          </RadioCard>
                        ))}
                      </RadioGroup>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {orderType === 'delivery' && (
                <div className="mt-5">
                  <h3 className="mb-3 font-semibold">{t('shop.checkout.address')}</h3>
                  {signedIn && addresses.isPending ? (
                    <Skeleton className="h-20 w-full rounded-xl" />
                  ) : (
                    <DeliveryAddressSection
                      zones={zones}
                      addresses={savedAddresses}
                      signedIn={signedIn}
                    />
                  )}
                </div>
              )}

              {orderType !== 'dineIn' && (
                <div className="mt-5">
                  <h3 className="mb-3 font-semibold">{t('shop.checkout.when')}</h3>
                  <RadioGroup
                    value={when}
                    onValueChange={(v) => form.setValue('when', v as 'asap' | 'scheduled')}
                    className="grid-cols-2"
                  >
                    <RadioCard value="asap" className="p-4" disabled={closedNow}>
                      <span className="font-medium">{t('shop.checkout.asap')}</span>
                      <span className="text-sm text-muted-foreground">
                        {orderType === 'delivery' && zone
                          ? t('shop.checkout.asapDelivery', {
                              from: zone.etaMinutes[0],
                              to: zone.etaMinutes[1],
                            })
                          : t('shop.checkout.asapPickup')}
                      </span>
                    </RadioCard>
                    <RadioCard value="scheduled" className="p-4">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Clock className="size-4" aria-hidden />
                        {t('shop.checkout.schedule')}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {t('shop.checkout.scheduleHint')}
                      </span>
                    </RadioCard>
                  </RadioGroup>
                  {when === 'scheduled' && (
                    <FormField
                      control={form.control}
                      name="scheduledFor"
                      render={({ field, fieldState }) => (
                        <FormItem className="mt-4">
                          <SchedulePicker
                            hours={restaurant.openingHours}
                            now={now}
                            value={field.value}
                            onChange={field.onChange}
                            invalid={Boolean(fieldState.error)}
                          />
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </div>
              )}
            </Section>

            {orderType !== 'dineIn' && (
              <Section step={2} title={t('shop.checkout.contact')}>
                {!signedIn && (
                  <p className="mb-4 rounded-xl bg-gold/10 px-3 py-2.5 text-sm">
                    <Link
                      to="/account"
                      search={{ redirect: '/checkout' }}
                      className="font-semibold text-gold-text underline-offset-4 hover:underline"
                    >
                      {t('shop.checkout.signInPrompt')}
                    </Link>{' '}
                    <span className="text-muted-foreground">
                      {t('shop.checkout.signInBenefit')}
                    </span>
                  </p>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>{t('shop.checkout.name')}</FormLabel>
                        <FormControl>
                          <Input {...field} autoComplete="name" className={shopField} />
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
                        <FormLabel required>{t('shop.checkout.phone')}</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel-national"
                            placeholder="50 123 4567"
                            dir="ltr"
                            className={cn(shopField, 'ps-16')}
                            leading={
                              <span className="text-base font-medium text-foreground">+971</span>
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </Section>
            )}

            <Section step={orderType === 'dineIn' ? 2 : 3} title={t('shop.checkout.payment')}>
              <PaymentSection
                orderType={orderType}
                onWalletPay={payWithWallet}
                disabled={busy || blocked}
              />
            </Section>
          </div>

          <aside className="mt-4 lg:mt-0" aria-labelledby="checkout-summary-title">
            <div className="space-y-4 rounded-2xl border bg-card p-5 shadow-soft lg:sticky lg:top-20">
              <h2 id="checkout-summary-title" className="text-lg font-bold">
                {t('shop.summary.title')}
              </h2>
              <ul className="space-y-1.5 text-sm">
                {lines.map((l) => (
                  <li
                    key={l.key}
                    className={cn(
                      'flex justify-between gap-3',
                      l.issue && 'text-muted-foreground line-through',
                    )}
                  >
                    <span className="min-w-0 truncate">
                      <span className="font-medium tabular-nums">{l.quantity}×</span>{' '}
                      {l.item ? localized(l.item) : t('shop.cart.missingItem')}
                    </span>
                    <span className="shrink-0 tabular-nums">{currency(l.total)}</span>
                  </li>
                ))}
              </ul>
              <CartSummaryRows
                totals={totals}
                promoCode={cart.promo?.code}
                deliveryPending={orderType === 'delivery' && !zone}
                className="border-t pt-4"
              />

              {blockedByHours && (
                <Notice tone="destructive">
                  <p className="font-semibold">
                    {orderType === 'dineIn'
                      ? t('shop.checkout.kitchenClosed')
                      : t('shop.checkout.closedTitle')}
                  </p>
                  <p>
                    {statusText}
                    {orderType !== 'dineIn' && <> · {t('shop.checkout.closedSchedule')}</>}
                  </p>
                  {orderType !== 'dineIn' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2"
                      onClick={() => form.setValue('when', 'scheduled')}
                    >
                      {t('shop.checkout.scheduleInstead')}
                    </Button>
                  )}
                </Notice>
              )}
              {shortfall > 0 && zone && (
                <Notice tone="warning">
                  <p className="font-semibold">{t('shop.checkout.belowMinimumTitle')}</p>
                  <p>
                    {t('shop.checkout.belowMinimum', {
                      zone: localized(zone),
                      min: currency(zone.minOrder),
                      amount: currency(shortfall),
                    })}
                  </p>
                  <Link
                    to="/cart"
                    className="mt-1 inline-block font-semibold underline-offset-4 hover:underline"
                  >
                    {t('shop.checkout.addMore')}
                  </Link>
                </Notice>
              )}

              <Button
                type="submit"
                size="xl"
                className="w-full justify-between"
                disabled={blocked}
                loading={busy}
              >
                <span>{busy ? t('shop.checkout.placing') : t('shop.checkout.place')}</span>
                {!busy && <span className="tabular-nums">{currency(totals.total)}</span>}
              </Button>
              <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                <ShieldCheck className="size-3.5" aria-hidden />
                {t('shop.checkout.terms')}
              </p>
            </div>
          </aside>
        </form>
      </Form>

      <ProcessingOverlay show={processing} />
      <UnavailableItemsDialog
        items={unavailable}
        lines={lines}
        onClose={() => setUnavailable([])}
        onRemove={(keys) => {
          keys.forEach((key) => dispatch(lineRemoved(key)))
          setUnavailable([])
          toast.success(t('shop.checkout.itemsRemoved'))
        }}
      />
    </div>
  )
}

function Notice({ tone, children }: { tone: 'warning' | 'destructive'; children: ReactNode }) {
  return (
    <div
      role="alert"
      className={cn(
        'flex gap-2.5 rounded-xl p-3 text-sm',
        tone === 'warning' ? 'bg-warning/10 text-warning' : 'bg-destructive/10 text-destructive',
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="space-y-0.5">{children}</div>
    </div>
  )
}

function ProcessingOverlay({ show }: { show: boolean }) {
  const { t } = useTranslation()
  return (
    <AnimatePresence>
      {show && (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] grid place-items-center bg-background/80 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="processing-title"
        >
          <m.div
            initial={{ scale: 0.94, y: 8 }}
            animate={{ scale: 1, y: 0 }}
            className="mx-6 flex max-w-xs flex-col items-center gap-4 rounded-3xl border bg-card p-8 text-center shadow-elevated"
          >
            <span className="relative grid size-16 place-items-center">
              <span className="absolute inset-0 animate-spin rounded-full border-4 border-primary/15 border-t-primary motion-reduce:animate-none" />
              <Lock className="size-6 text-primary" aria-hidden />
            </span>
            <p id="processing-title" className="font-semibold">
              {t('shop.checkout.processing')}
            </p>
            <p className="text-sm text-muted-foreground">{t('shop.checkout.processingHint')}</p>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  )
}
