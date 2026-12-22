import { Banknote, CreditCard, Lock, Smartphone, Wallet } from 'lucide-react'
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import type { OrderType } from '@/features/customer-menu/schemas/menu.schema'
import type { PaymentMethod } from '@/features/order-tracking/schemas/order.schema'
import { usePublicConfig } from '@/features/settings/api/use-system-config'
import type { PublicConfig } from '@/features/settings/schemas/system-config.schema'
import { USE_MOCKS } from '@/services/api'
import { cardBrand, digitsOnly, formatCardNumber, formatExpiry } from '../lib/card'
import type { CheckoutValues } from '../schemas/checkout.schema'
import { shopField } from './delivery-address-section'

const ICONS = { cash: Banknote, card: CreditCard, online: Wallet } as const

/**
 * Methods for an order type, narrowed by Settings → Channels & payments. Dine-in "cash" means
 * "pay at the table", which the waiter takes as cash or card.
 */
export const paymentMethodsFor = (
  orderType: OrderType,
  enabled?: PublicConfig['payments'],
): PaymentMethod[] => {
  const all: PaymentMethod[] =
    orderType === 'dineIn' ? ['cash', 'online'] : ['cash', 'card', 'online']
  if (!enabled) return all
  return all.filter((m) =>
    m === 'cash' && orderType === 'dineIn' ? enabled.cash || enabled.card : enabled[m],
  )
}

interface PaymentSectionProps {
  orderType: OrderType
  onWalletPay: (wallet: 'apple' | 'google') => void
  disabled?: boolean
}

export function PaymentSection({ orderType, onWalletPay, disabled }: PaymentSectionProps) {
  const { t } = useTranslation()
  const form = useFormContext<CheckoutValues>()
  const method = form.watch('paymentMethod')
  const brand = cardBrand(form.watch('card.number'))
  const payments = usePublicConfig().data?.payments
  const wallets = payments?.wallets ?? true

  return (
    <div className="space-y-4">
      <RadioGroup
        value={method}
        onValueChange={(v) => form.setValue('paymentMethod', v as PaymentMethod)}
        aria-label={t('shop.checkout.payment')}
      >
        {paymentMethodsFor(orderType, payments).map((m) => {
          const Icon = ICONS[m]
          return (
            <RadioCard key={m} value={m} className="flex-row items-center gap-3 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted">
                <Icon className="size-5 text-muted-foreground" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{t(`shop.payment.${orderType}.${m}`)}</span>
                <span className="block text-sm text-muted-foreground">
                  {t(`shop.payment.${orderType}.${m}Hint`)}
                </span>
              </span>
            </RadioCard>
          )
        })}
      </RadioGroup>

      {method === 'online' && (
        <div className="space-y-4 rounded-2xl border bg-muted/30 p-4">
          {wallets && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onWalletPay('apple')}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-black text-[15px] font-semibold text-white transition hover:bg-black/85 disabled:opacity-50 dark:bg-white dark:text-black"
              >
                <Smartphone className="size-4" aria-hidden />
                {t('shop.payment.applePay')}
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onWalletPay('google')}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl border bg-background text-[15px] font-semibold transition hover:bg-accent disabled:opacity-50"
              >
                <Wallet className="size-4" aria-hidden />
                {t('shop.payment.googlePay')}
              </button>
            </div>
          )}
          {wallets && (
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {t('shop.payment.orCard')}
              <span className="h-px flex-1 bg-border" />
            </div>
          )}

          <FormField
            control={form.control}
            name="card.number"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('shop.payment.cardNumber')}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    onChange={(e) => field.onChange(formatCardNumber(e.target.value))}
                    inputMode="numeric"
                    autoComplete="cc-number"
                    placeholder="1234 5678 9012 3456"
                    dir="ltr"
                    className={shopField}
                    trailing={
                      brand ? (
                        <Badge variant="outline" className="me-1.5 uppercase">
                          {brand}
                        </Badge>
                      ) : undefined
                    }
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="card.expiry"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('shop.payment.expiry')}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      onChange={(e) => field.onChange(formatExpiry(e.target.value))}
                      inputMode="numeric"
                      autoComplete="cc-exp"
                      placeholder={t('shop.payment.expiryPlaceholder')}
                      dir="ltr"
                      className={shopField}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="card.cvc"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('shop.payment.cvc')}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      onChange={(e) => field.onChange(digitsOnly(e.target.value).slice(0, 4))}
                      inputMode="numeric"
                      autoComplete="cc-csc"
                      placeholder="123"
                      dir="ltr"
                      className={shopField}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="card.holder"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('shop.payment.holder')}</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="cc-name" className={shopField} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {t('shop.payment.secure')}
          </p>
          {USE_MOCKS && (
            <p className="rounded-lg bg-info/10 px-3 py-2 text-xs text-info">
              {t('shop.payment.testCards')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
