import { Delete, Minus, Plus } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

/** Appends a key to an amount typed on a keypad ("12.5" + "0" → "12.50"; max 2 decimals). */
export function typeAmount(current: string, key: string, maxLength = 9): string {
  if (key === 'back') return current.slice(0, -1)
  if (key === 'clear') return ''
  if (key === '.') return current.includes('.') ? current : (current || '0') + '.'
  if (current.includes('.') && current.split('.')[1]!.length >= 2) return current
  if (current === '0' && key !== '.') return key === '00' ? current : key
  const next = current + key
  return next.length > maxLength ? current : next
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

/**
 * Big touch keypad for amounts (payment, cash in/out, discounts). Also listens to the physical
 * keyboard while `keyboard` is true.
 */
export function NumPad({
  value,
  onChange,
  decimals = true,
  keyboard = true,
  className,
}: {
  value: string
  onChange: (value: string) => void
  decimals?: boolean
  keyboard?: boolean
  className?: string
}) {
  const { t } = useTranslation()

  useEffect(() => {
    if (!keyboard) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable="true"]')) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^\d$/.test(e.key)) onChange(typeAmount(value, e.key))
      else if (e.key === '.' && decimals) onChange(typeAmount(value, '.'))
      else if (e.key === 'Backspace') onChange(typeAmount(value, 'back'))
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keyboard, value, onChange, decimals])

  const key =
    'grid h-14 select-none place-items-center rounded-xl border bg-card text-xl font-semibold tabular-nums shadow-soft transition active:scale-95 active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
  return (
    <div className={cn('grid grid-cols-3 gap-2', className)} dir="ltr">
      {KEYS.map((k) => (
        <button
          key={k}
          type="button"
          className={key}
          onClick={() => onChange(typeAmount(value, k))}
        >
          {k}
        </button>
      ))}
      <button
        type="button"
        className={key}
        onClick={() => onChange(typeAmount(value, decimals ? '.' : '00'))}
      >
        {decimals ? '.' : '00'}
      </button>
      <button type="button" className={key} onClick={() => onChange(typeAmount(value, '0'))}>
        0
      </button>
      <button
        type="button"
        className={cn(key, 'text-muted-foreground')}
        onClick={() => onChange(typeAmount(value, 'back'))}
        onDoubleClick={() => onChange('')}
        aria-label={t('ops.keypad.backspace')}
      >
        <Delete className="size-6" />
      </button>
    </div>
  )
}

/** − n + with 48 px targets (POS lines, guests, seats). */
export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label,
  className,
  disabled,
}: {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  label: string
  className?: string
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const btn =
    'grid size-12 shrink-0 place-items-center rounded-xl text-primary transition hover:bg-primary/10 active:scale-95 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex items-center rounded-xl border bg-card', className)}
    >
      <button
        type="button"
        className={btn}
        disabled={disabled || value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        aria-label={t('ops.keypad.decrease')}
      >
        <Minus className="size-5" />
      </button>
      <span className="min-w-8 text-center text-lg font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={btn}
        disabled={disabled || value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        aria-label={t('ops.keypad.increase')}
      >
        <Plus className="size-5" />
      </button>
    </div>
  )
}
