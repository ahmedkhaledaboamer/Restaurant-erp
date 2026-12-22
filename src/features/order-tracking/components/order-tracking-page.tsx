import { Link } from '@tanstack/react-router'
import { m } from 'framer-motion'
import {
  Bike,
  CreditCard,
  FlaskConical,
  MapPin,
  Phone,
  ReceiptText,
  SearchX,
  Store,
  UtensilsCrossed,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { FoodImage } from '@/components/storefront/food-image'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { CartSummaryRows } from '@/features/cart/components/cart-summary-rows'
import { useTable } from '@/features/customer-menu/api/use-menu'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { isApiError, USE_MOCKS } from '@/services/api'
import { TRACKING_INTERVAL, useOrder } from '../api/use-orders'
import { type CustomerOrder, isTerminalStatus, STATUS_FLOW } from '../schemas/order.schema'
import { OrderRating } from './order-rating'
import { StatusStepper } from './status-stepper'
import { haptic } from '@/components/storefront/haptic'

export function OrderTrackingPage({
  orderId,
  justPlaced,
}: {
  orderId: string
  justPlaced: boolean
}) {
  const { t } = useTranslation()
  const query = useOrder(orderId)
  useDocumentTitle(
    query.data ? t('shop.order.titleNumber', { number: query.data.number }) : t('shop.order.title'),
  )

  if (query.isPending)
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6" aria-busy="true">
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    )
  if (query.isError) {
    const notFound = isApiError(query.error) && query.error.status === 404
    return notFound ? (
      <EmptyState
        icon={SearchX}
        title={t('shop.order.notFoundTitle')}
        description={t('shop.order.notFoundDescription')}
        className="min-h-[60vh]"
        action={
          <Button asChild>
            <Link to="/menu">{t('shop.cart.browseMenu')}</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
        className="min-h-[60vh]"
      />
    )
  }
  return <OrderView order={query.data} justPlaced={justPlaced} />
}

function OrderView({ order, justPlaced }: { order: CustomerOrder; justPlaced: boolean }) {
  const { t } = useTranslation()
  const { localized, pick, currency, clock, dateTime, phone } = useLocale()
  const done = isTerminalStatus(order.status)
  const flow = STATUS_FLOW[order.orderType]
  const progress = Math.max(0, flow.indexOf(order.status)) / (flow.length - 1)
  const table = useTable(order.orderType === 'dineIn' ? order.table?.token : null)

  // Announce status changes (not the first render)
  const announce = useRef<HTMLParagraphElement>(null)
  const lastStatus = useRef(order.status)
  useEffect(() => {
    if (lastStatus.current !== order.status && announce.current) {
      announce.current.textContent = t('shop.order.statusChanged', {
        status: t(`shop.status.${order.status}`),
      })
      haptic([10, 40, 10])
    }
    lastStatus.current = order.status
  }, [order.status, t])

  const etaLabel =
    order.orderType === 'delivery'
      ? t('shop.order.etaDelivery', { time: clock(order.estimatedAt) })
      : order.orderType === 'pickup'
        ? t('shop.order.etaPickup', { time: clock(order.estimatedAt) })
        : t('shop.order.etaDineIn', { time: clock(order.estimatedAt) })

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <p ref={announce} className="sr-only" aria-live="polite" />

      {justPlaced && <SuccessHero order={order} />}

      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="space-y-4">
          <section
            aria-labelledby="track-title"
            className="rounded-2xl border bg-card p-5 shadow-soft"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted-foreground">
                  {t('shop.order.titleNumber', { number: order.number })}
                </p>
                <h1 id="track-title" className="text-2xl font-bold tracking-tight">
                  {t(`shop.order.headline.${order.status}`)}
                </h1>
                {!done && <p className="mt-1 text-sm font-medium text-primary">{etaLabel}</p>}
                {order.scheduledFor && !done && (
                  <p className="text-sm text-muted-foreground">
                    {t('shop.order.scheduledFor', { time: dateTime(order.scheduledFor) })}
                  </p>
                )}
              </div>
              <Badge variant={done ? 'success' : 'brand'} dot>
                {t(`shop.orderType.${order.orderType}`)}
              </Badge>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
              <m.div
                className="h-full rounded-full bg-brand-gradient"
                initial={false}
                animate={{ width: `${Math.max(6, progress * 100)}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              />
            </div>
            <div className="mt-6">
              <StatusStepper order={order} />
            </div>
            {USE_MOCKS && !done && (
              <p className="mt-5 flex items-start gap-2 rounded-xl bg-info/10 px-3 py-2 text-xs text-info">
                <FlaskConical className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {t('shop.order.demoNote', { seconds: TRACKING_INTERVAL / 1000 })}
              </p>
            )}
          </section>

          {order.orderType === 'dineIn' && order.table && (
            <section className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4 shadow-soft">
              <UtensilsCrossed className="size-5 text-primary" aria-hidden />
              <div className="flex-1">
                <p className="font-semibold">
                  {t('shop.table.title', { number: order.table.number })}
                </p>
                {table.data?.session && (
                  <p className="text-sm text-muted-foreground">
                    {t('shop.order.tableBill', {
                      count: table.data.session.rounds.length,
                      total: currency(table.data.session.total),
                    })}
                  </p>
                )}
              </div>
              <Button asChild variant="soft" className="h-11 rounded-xl">
                <Link to="/t/$tableToken" params={{ tableToken: order.table.token }}>
                  {t('shop.order.orderMore')}
                </Link>
              </Button>
            </section>
          )}

          {done && <OrderRating order={order} />}
        </div>

        <aside className="space-y-4">
          <section
            aria-labelledby="order-details-title"
            className="rounded-2xl border bg-card p-5 shadow-soft"
          >
            <h2 id="order-details-title" className="mb-3 text-lg font-bold">
              {t('shop.order.details')}
            </h2>
            <ul className="divide-y">
              {order.lines.map((line) => (
                <li key={line.id} className="flex gap-3 py-3 first:pt-0">
                  <FoodImage
                    image={line.image}
                    alt=""
                    sizes="48px"
                    className="size-12 shrink-0 rounded-lg"
                  />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">
                      <span className="tabular-nums">{line.quantity}×</span> {localized(line)}
                    </p>
                    {(line.sizeNameEn || line.modifiers.length > 0) && (
                      <p className="text-xs text-muted-foreground">
                        {[
                          line.sizeNameEn ? pick(line.sizeNameEn, line.sizeNameAr ?? '') : null,
                          line.modifiers
                            .map((mod) => pick(mod.nameEn, mod.nameAr))
                            .join(pick(', ', '، ')),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    {line.note && (
                      <p className="text-xs italic text-muted-foreground">“{line.note}”</p>
                    )}
                  </div>
                  <span className="shrink-0 text-sm tabular-nums">{currency(line.total)}</span>
                </li>
              ))}
            </ul>
            <CartSummaryRows
              totals={order.totals}
              promoCode={order.promoCode}
              className="mt-3 border-t pt-4"
            />
          </section>

          <section className="space-y-3 rounded-2xl border bg-card p-5 text-sm shadow-soft">
            {order.address && (
              <InfoRow icon={MapPin} label={t('shop.order.deliverTo')}>
                {order.address.building}, {order.address.apartment}
                {order.address.street && `, ${order.address.street}`}
              </InfoRow>
            )}
            <InfoRow
              icon={order.orderType === 'delivery' ? Bike : Store}
              label={
                order.orderType === 'pickup' ? t('shop.order.pickupFrom') : t('shop.order.branch')
              }
            >
              {localized(order.branch)}
              <span className="block text-muted-foreground">{order.branch.address}</span>
            </InfoRow>
            <InfoRow icon={CreditCard} label={t('shop.order.payment')}>
              {t(`shop.payment.${order.orderType}.${order.paymentMethod}`)} ·{' '}
              <span
                className={
                  order.paymentStatus === 'paid' ? 'text-success' : 'text-muted-foreground'
                }
              >
                {t(`shop.order.paymentStatus.${order.paymentStatus}`)}
              </span>
            </InfoRow>
            {order.kitchenNote && (
              <InfoRow icon={ReceiptText} label={t('shop.cart.kitchenNote')}>
                {order.kitchenNote}
              </InfoRow>
            )}
            <p className="text-xs text-muted-foreground">
              {t('shop.order.placedAt', { time: dateTime(order.createdAt) })}
            </p>
            <Button asChild variant="outline" className="h-11 w-full rounded-xl">
              <a href={`tel:${order.branch.phone}`}>
                <Phone aria-hidden />
                {t('shop.order.call')} <span dir="ltr">{phone(order.branch.phone)}</span>
              </a>
            </Button>
          </section>

          {order.pointsEarned > 0 && (
            <p className="rounded-2xl bg-gold/10 p-4 text-sm font-medium text-gold-text">
              {t('shop.order.pointsEarned', { count: order.pointsEarned })}
            </p>
          )}
        </aside>
      </div>
    </div>
  )
}

function InfoRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof MapPin
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-medium">{children}</p>
      </div>
    </div>
  )
}

/** Animated check + order number, shown right after checkout. */
function SuccessHero({ order }: { order: CustomerOrder }) {
  const { t } = useTranslation()
  return (
    <section className="relative overflow-hidden rounded-3xl bg-brand-gradient px-6 py-10 text-center text-white shadow-elevated">
      <Confetti />
      <m.div
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 16 }}
        className="relative mx-auto grid size-20 place-items-center rounded-full bg-white/15 ring-8 ring-white/10"
      >
        <svg viewBox="0 0 52 52" className="size-12" aria-hidden>
          <m.circle
            cx="26"
            cy="26"
            r="23"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
          <m.path
            d="M15 27l7 7 15-16"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ delay: 0.4, duration: 0.35, ease: 'easeOut' }}
          />
        </svg>
      </m.div>
      <m.h1
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="relative mt-5 text-2xl font-bold sm:text-3xl"
      >
        {t('shop.order.placedTitle')}
      </m.h1>
      <m.p
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="relative mt-2 text-white/85"
      >
        {t('shop.order.placedNumber', { number: order.number })}
      </m.p>
    </section>
  )
}

const CONFETTI = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 73) % 100}%`,
  delay: (i % 7) * 0.08,
  rotate: (i * 47) % 360,
  color: i % 3 === 0 ? 'bg-gold' : i % 3 === 1 ? 'bg-white' : 'bg-brand-200',
}))

function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {CONFETTI.map((c, i) => (
        <m.span
          key={i}
          className={`absolute top-0 h-3 w-1.5 rounded-sm ${c.color}`}
          style={{ left: c.left }}
          initial={{ y: -20, opacity: 0, rotate: 0 }}
          animate={{ y: 260, opacity: [0, 1, 1, 0], rotate: c.rotate }}
          transition={{ delay: c.delay, duration: 1.8, ease: 'easeIn' }}
        />
      ))}
    </div>
  )
}
