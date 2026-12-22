import { BadgePercent, CheckCircle2, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { useValidatePromo } from '../api/use-promo'
import type { CartTotals } from '../lib/pricing'
import { type Cart, promoApplied, selectOrderContext } from '../slice'

/**
 * Promo code entry. The server checks the code exists, is not expired and fits the order
 * type; the minimum order is checked live here, so the message updates as the cart changes.
 */
export function PromoCodeField({ cart, totals }: { cart: Cart; totals: CartTotals }) {
  const { t } = useTranslation()
  const { currency, pick } = useLocale()
  const dispatch = useAppDispatch()
  const { orderType } = useAppSelector(selectOrderContext)
  const validate = useValidatePromo()
  const [code, setCode] = useState('')
  const promo = cart.promo

  if (promo) {
    const status = totals.promoStatus
    const ok = status === 'applied'
    return (
      <div
        className={cn(
          'flex items-start gap-3 rounded-xl border p-3',
          ok ? 'border-success/30 bg-success/5' : 'border-warning/40 bg-warning/5',
        )}
        role="status"
      >
        {ok ? (
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        ) : (
          <BadgePercent className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
        )}
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold">
            {promo.code}
            {ok && (
              <span className="ms-2 font-medium text-success">−{currency(totals.discount)}</span>
            )}
          </p>
          <p className="text-muted-foreground">
            {status === 'minNotMet'
              ? t('shop.promo.minNotMet', {
                  amount: currency(totals.promoShortfall),
                  min: currency(promo.minOrder),
                })
              : status === 'expired'
                ? t('errors.codes.PROMO_EXPIRED')
                : status === 'notForOrderType'
                  ? t('errors.codes.PROMO_NOT_FOR_ORDER_TYPE')
                  : pick(promo.descriptionEn, promo.descriptionAr)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => dispatch(promoApplied(null))}
          className="-m-1 grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label={t('shop.promo.remove', { code: promo.code })}
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }

  const apply = () => {
    const value = code.trim().toUpperCase()
    if (!value) return
    validate.mutate(
      { code: value, orderType },
      {
        onSuccess: (result) => {
          dispatch(promoApplied(result))
          setCode('')
        },
      },
    )
  }

  const errorId = 'promo-error'
  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          apply()
        }}
      >
        <label className="relative flex-1">
          <span className="sr-only">{t('shop.promo.label')}</span>
          <BadgePercent
            className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            value={code}
            onChange={(e) => {
              setCode(e.target.value)
              if (validate.isError) validate.reset()
            }}
            placeholder={t('shop.promo.placeholder')}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={validate.isError || undefined}
            aria-describedby={validate.isError ? errorId : undefined}
            className={cn(
              'h-11 w-full rounded-xl border bg-card pe-3 ps-10 text-base uppercase tracking-wide placeholder:normal-case placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15',
              validate.isError
                ? 'border-destructive'
                : 'border-input focus-visible:border-primary/50',
            )}
          />
        </label>
        <Button
          type="submit"
          variant="outline"
          className="h-11 rounded-xl px-5"
          loading={validate.isPending}
          disabled={!code.trim()}
        >
          {t('shop.promo.apply')}
        </Button>
      </form>
      {validate.isError && (
        <p id={errorId} role="alert" className="mt-1.5 text-sm font-medium text-destructive">
          {getErrorMessage(validate.error)}
        </p>
      )}
    </div>
  )
}
