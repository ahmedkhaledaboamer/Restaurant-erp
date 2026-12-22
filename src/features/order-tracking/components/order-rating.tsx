import { CheckCircle2, Star } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { useRateOrder } from '../api/use-orders'
import type { CustomerOrder } from '../schemas/order.schema'

function StarInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (v: number) => void
}) {
  const { t } = useTranslation()
  const [hover, setHover] = useState(0)
  const shown = hover || value
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div className="flex" role="radiogroup" aria-label={label} onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={t('shop.rating.stars', { count: n })}
            onClick={() => onChange(n)}
            onMouseEnter={() => setHover(n)}
            className="grid size-11 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-90"
          >
            <Star
              className={cn(
                'size-8 transition-colors',
                n <= shown ? 'fill-gold text-gold' : 'text-muted-foreground/40',
              )}
              aria-hidden
            />
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/** Shown once the order is complete: food and service stars plus a comment. */
export function OrderRating({ order }: { order: CustomerOrder }) {
  const { t } = useTranslation()
  const rate = useRateOrder(order.id)
  const [food, setFood] = useState(0)
  const [service, setService] = useState(0)
  const [comment, setComment] = useState('')

  if (order.rating)
    return (
      <div className="flex items-start gap-3 rounded-2xl border bg-success/5 p-4">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        <div>
          <p className="font-semibold">{t('shop.rating.thanks')}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('shop.rating.summary', { food: order.rating.food, service: order.rating.service })}
          </p>
          {order.rating.comment && <p className="mt-1 text-sm italic">“{order.rating.comment}”</p>}
        </div>
      </div>
    )

  return (
    <form
      className="space-y-4 rounded-2xl border bg-card p-5 shadow-soft"
      onSubmit={(e) => {
        e.preventDefault()
        if (!food || !service) return
        rate.mutate(
          { food, service, comment },
          {
            onSuccess: () => toast.success(t('shop.rating.thanks')),
            onError: (error) => toast.error(getErrorMessage(error)),
          },
        )
      }}
    >
      <div>
        <h2 className="text-lg font-bold">{t('shop.rating.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('shop.rating.subtitle')}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <StarInput label={t('shop.rating.food')} value={food} onChange={setFood} />
        <StarInput label={t('shop.rating.service')} value={service} onChange={setService} />
      </div>
      <div>
        <label htmlFor="rating-comment" className="text-sm font-medium">
          {t('shop.rating.comment')}
        </label>
        <textarea
          id="rating-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value.slice(0, 500))}
          rows={3}
          placeholder={t('shop.rating.commentPlaceholder')}
          className="mt-1.5 w-full resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-base placeholder:text-muted-foreground focus-visible:border-primary/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15"
        />
      </div>
      <Button type="submit" size="lg" disabled={!food || !service} loading={rate.isPending}>
        {t('shop.rating.submit')}
      </Button>
    </form>
  )
}
