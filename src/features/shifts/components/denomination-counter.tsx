import { Banknote, Coins, Minus, Plus, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { type CashCount, COINS, countTotal, NOTES } from '../schemas/shift.schema'

/** Counts the drawer by note and coin (AED 1000 → 25 fils); the total updates as you tap. */
export function DenominationCounter({
  value,
  onChange,
  className,
}: {
  value: CashCount
  onChange: (value: CashCount) => void
  className?: string
}) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const set = (denomination: number, count: number) =>
    onChange({ ...value, [String(denomination)]: Math.max(0, Math.min(9999, count)) })

  const tile = (d: number, coin: boolean) => {
    const count = value[String(d)] ?? 0
    const label =
      d < 1
        ? t('shifts.count.fils', { value: Math.round(d * 100) })
        : currency(d).replace('.00', '')
    return (
      <div
        key={d}
        className={cn(
          'flex flex-col gap-2 rounded-xl border bg-card p-2.5 shadow-soft transition',
          count > 0 && 'border-primary/40 bg-primary/5',
        )}
      >
        <button
          type="button"
          onClick={() => set(d, count + 1)}
          className="flex min-h-12 items-center gap-2 rounded-lg px-1 text-start active:scale-[0.98]"
          aria-label={t('shifts.count.add', { value: label })}
        >
          {coin ? (
            <Coins className="size-5 shrink-0 text-gold-text" />
          ) : (
            <Banknote className="size-5 shrink-0 text-success" />
          )}
          <span className="font-semibold tabular-nums">{label}</span>
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => set(d, count - 1)}
            disabled={count === 0}
            className="grid size-12 shrink-0 place-items-center rounded-lg border bg-background text-primary disabled:opacity-40"
            aria-label={t('shifts.count.remove', { value: label })}
          >
            <Minus className="size-4" />
          </button>
          <input
            inputMode="numeric"
            value={count || ''}
            placeholder="0"
            onChange={(e) => set(d, Number(e.target.value.replace(/\D/g, '')) || 0)}
            onFocus={(e) => e.target.select()}
            className="h-12 min-w-0 flex-1 rounded-lg border bg-background text-center text-lg font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            aria-label={t('shifts.count.countOf', { value: label })}
          />
          <button
            type="button"
            onClick={() => set(d, count + 1)}
            className="grid size-12 shrink-0 place-items-center rounded-lg border bg-background text-primary"
            aria-label={t('shifts.count.add', { value: label })}
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>
    )
  }

  const total = countTotal(value)
  return (
    <div className={cn('space-y-4', className)}>
      <div>
        <p className="mb-2 text-sm font-medium text-muted-foreground">{t('shifts.count.notes')}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {NOTES.map((d) => tile(d, false))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-muted-foreground">{t('shifts.count.coins')}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {COINS.map((d) => tile(d, true))}
        </div>
      </div>
      <div className="flex items-center justify-between rounded-xl bg-muted/60 px-4 py-3">
        <div>
          <p className="text-sm text-muted-foreground">{t('shifts.count.total')}</p>
          <p className="text-2xl font-bold tabular-nums" data-testid="count-total">
            {currency(total)}
          </p>
        </div>
        <Button variant="ghost" onClick={() => onChange({})} disabled={total === 0}>
          <RotateCcw />
          {t('shifts.count.reset')}
        </Button>
      </div>
    </div>
  )
}
