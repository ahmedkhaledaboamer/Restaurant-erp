import { useTranslation } from 'react-i18next'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import type { CartTotals } from '../lib/pricing'

interface CartSummaryRowsProps {
  totals: CartTotals
  /** Delivery with no address yet: the fee is shown as "at checkout" */
  deliveryPending?: boolean
  promoCode?: string | null
  className?: string
}

/** Subtotal → discount → service → delivery → VAT → total, from `calculateTotals`. */
export function CartSummaryRows({
  totals,
  deliveryPending,
  promoCode,
  className,
}: CartSummaryRowsProps) {
  const { t } = useTranslation()
  const { currency, percent } = useLocale()
  const row = 'flex items-baseline justify-between gap-4'
  return (
    <dl className={cn('space-y-2 text-sm', className)}>
      <div className={row}>
        <dt className="text-muted-foreground">{t('shop.summary.subtotal')}</dt>
        <dd className="tabular-nums">{currency(totals.subtotal)}</dd>
      </div>
      {totals.discount > 0 && (
        <div className={cn(row, 'text-success')}>
          <dt>
            {promoCode
              ? t('shop.summary.discountCode', { code: promoCode })
              : t('shop.summary.discount')}
          </dt>
          <dd className="tabular-nums">−{currency(totals.discount)}</dd>
        </div>
      )}
      {totals.serviceChargeRate > 0 && (
        <div className={row}>
          <dt className="text-muted-foreground">
            {t('shop.summary.service', { rate: percent(totals.serviceChargeRate, 0) })}
          </dt>
          <dd className="tabular-nums">{currency(totals.serviceCharge)}</dd>
        </div>
      )}
      {(totals.deliveryFee > 0 || totals.deliveryFeeWaived || deliveryPending) && (
        <div className={row}>
          <dt className="text-muted-foreground">{t('shop.summary.delivery')}</dt>
          <dd className="tabular-nums">
            {deliveryPending ? (
              <span className="text-muted-foreground">{t('shop.summary.deliveryAtCheckout')}</span>
            ) : totals.deliveryFeeWaived ? (
              <span className="font-medium text-success">{t('shop.summary.free')}</span>
            ) : (
              currency(totals.deliveryFee)
            )}
          </dd>
        </div>
      )}
      <div className={row}>
        <dt className="text-muted-foreground">
          {totals.vatIncluded
            ? t('shop.summary.vatIncluded', { rate: percent(totals.vatRate, 0) })
            : t('shop.summary.vat', { rate: percent(totals.vatRate, 0) })}
        </dt>
        <dd className="tabular-nums text-muted-foreground">{currency(totals.vat)}</dd>
      </div>
      <div className={cn(row, 'border-t pt-3 text-base font-bold')}>
        <dt>{t('shop.summary.total')}</dt>
        <dd className="tabular-nums">{currency(totals.total)}</dd>
      </div>
    </dl>
  )
}
