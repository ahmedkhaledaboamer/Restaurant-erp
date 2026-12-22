import { useNavigate } from '@tanstack/react-router'
import { m } from 'framer-motion'
import { Crown, Gift, Minus, Plus, Sparkles, TicketPercent } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useValidatePromo } from '@/features/cart/api/use-promo'
import { promoApplied, selectOrderContext } from '@/features/cart/slice'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { useLoyalty } from '../api/use-customer'
import { GOLD_THRESHOLD, type LoyaltySummary } from '../schemas/customer.schema'

export function LoyaltyPage() {
  const loyalty = useLoyalty()
  if (loyalty.isPending)
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-48 w-full rounded-3xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    )
  if (loyalty.isError)
    return (
      <ErrorState
        error={loyalty.error}
        onRetry={() => void loyalty.refetch()}
        retrying={loyalty.isFetching}
      />
    )
  return <LoyaltyView data={loyalty.data} />
}

function LoyaltyView({ data }: { data: LoyaltySummary }) {
  const { t } = useTranslation()
  const { number, currency, pick, date } = useLocale()
  const gold = data.tier === 'gold'
  const progress = Math.min(1, data.lifetimePoints / GOLD_THRESHOLD)

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="balance-title"
        className={cn(
          'relative overflow-hidden rounded-3xl p-6 shadow-elevated',
          gold ? 'bg-gold-gradient text-gold-foreground' : 'bg-brand-gradient text-white',
        )}
      >
        <Sparkles aria-hidden className="absolute -end-6 -top-6 size-40 opacity-10" />
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <p id="balance-title" className="text-sm opacity-85">
              {t('shop.loyalty.balance')}
            </p>
            <m.p
              initial={{ y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="mt-1 text-4xl font-bold tabular-nums"
            >
              {number(data.points)}
            </m.p>
            <p className="mt-1 text-sm opacity-85">
              {t('shop.loyalty.worth', { amount: currency(data.pointsValue) })}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm font-semibold backdrop-blur">
            <Crown className="size-4" aria-hidden />
            {t(`shop.loyalty.tier.${data.tier}`)}
          </span>
        </div>
        <div className="relative mt-6">
          {data.nextTier ? (
            <>
              <div
                className="h-2 overflow-hidden rounded-full bg-white/25"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={GOLD_THRESHOLD}
                aria-valuenow={data.lifetimePoints}
                aria-label={t('shop.loyalty.progressLabel')}
              >
                <m.div
                  className="h-full rounded-full bg-white"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress * 100}%` }}
                  transition={{ duration: 0.9, ease: 'easeOut' }}
                />
              </div>
              <p className="mt-2 text-sm opacity-90">
                {t('shop.loyalty.toGold', {
                  count: data.pointsToNextTier,
                  formatted: number(data.pointsToNextTier),
                })}
              </p>
            </>
          ) : (
            <p className="text-sm opacity-90">{t('shop.loyalty.goldPerks')}</p>
          )}
        </div>
      </section>

      <p className="rounded-2xl bg-muted/60 p-4 text-sm text-muted-foreground">
        {t('shop.loyalty.howItWorks')}
      </p>

      <section aria-labelledby="coupons-title">
        <h2 id="coupons-title" className="mb-3 text-lg font-bold">
          {t('shop.loyalty.coupons')}
        </h2>
        {data.coupons.length === 0 ? (
          <EmptyState icon={TicketPercent} title={t('shop.loyalty.noCoupons')} compact />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {data.coupons.map((c) => (
              <CouponCard
                key={c.code}
                code={c.code}
                description={pick(c.descriptionEn, c.descriptionAr)}
                expires={c.expiresAt ? date(c.expiresAt) : null}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history-title">
        <h2 id="history-title" className="mb-3 text-lg font-bold">
          {t('shop.loyalty.history')}
        </h2>
        {data.history.length === 0 ? (
          <EmptyState icon={Gift} title={t('shop.loyalty.noHistory')} compact />
        ) : (
          <ul className="divide-y rounded-2xl border bg-card px-4 shadow-soft">
            {data.history.map((tx) => {
              const positive = tx.points > 0
              return (
                <li key={tx.id} className="flex items-center gap-3 py-3">
                  <span
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-full',
                      positive ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {positive ? (
                      <Plus className="size-4" aria-hidden />
                    ) : (
                      <Minus className="size-4" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {pick(tx.descriptionEn, tx.descriptionAr)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {date(tx.createdAt)} · {t(`shop.loyalty.txType.${tx.type}`)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'font-semibold tabular-nums',
                      positive ? 'text-success' : 'text-muted-foreground',
                    )}
                  >
                    {positive ? '+' : '−'}
                    {number(Math.abs(tx.points))}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

function CouponCard({
  code,
  description,
  expires,
}: {
  code: string
  description: string
  expires: string | null
}) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const { orderType } = useAppSelector(selectOrderContext)
  const validate = useValidatePromo()
  return (
    <li className="relative flex overflow-hidden rounded-2xl border bg-card shadow-soft">
      <div className="grid w-16 shrink-0 place-items-center border-e border-dashed bg-gold/10 text-gold-text">
        <TicketPercent className="size-6" aria-hidden />
      </div>
      <div className="min-w-0 flex-1 p-4">
        <Badge variant="gold" className="font-mono tracking-wider">
          {code}
        </Badge>
        <p className="mt-2 text-sm">{description}</p>
        {expires && (
          <p className="mt-1 text-xs text-muted-foreground">
            {t('shop.loyalty.expires', { date: expires })}
          </p>
        )}
        <Button
          variant="soft"
          size="sm"
          className="mt-3 h-10 rounded-xl"
          loading={validate.isPending}
          onClick={() =>
            validate.mutate(
              { code, orderType },
              {
                onSuccess: (promo) => {
                  dispatch(promoApplied(promo))
                  toast.success(t('shop.offers.applied', { code }))
                  void navigate({ to: '/cart' })
                },
                onError: (e) => toast.error(getErrorMessage(e)),
              },
            )
          }
        >
          {t('shop.loyalty.useCoupon')}
        </Button>
      </div>
    </li>
  )
}
