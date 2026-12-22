import { Minus, Plus, Trash2 } from 'lucide-react'
import { AnimatePresence, m } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

interface QuantityStepperProps {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  /** Shows a bin instead of "−" at the minimum, so the last tap removes the line */
  removable?: boolean
  size?: 'sm' | 'md'
  label: string
  className?: string
}

/** − 2 + with 44px touch targets; the number rolls when it changes. */
export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  removable = false,
  size = 'md',
  label,
  className,
}: QuantityStepperProps) {
  const { t } = useTranslation()
  const atMin = value <= min
  const showRemove = removable && value <= 1
  const btn = cn(
    'grid shrink-0 place-items-center rounded-full text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-40 active:scale-95',
    size === 'sm' ? 'size-9' : 'size-11',
  )
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex items-center rounded-full border border-primary/20 bg-card shadow-soft',
        className,
      )}
    >
      <button
        type="button"
        className={btn}
        onClick={() => onChange(value - 1)}
        disabled={atMin && !showRemove}
        aria-label={showRemove ? t('shop.cart.remove') : t('shop.stepper.decrease')}
      >
        {showRemove ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
      </button>
      <span
        className={cn(
          'relative grid overflow-hidden text-center font-semibold tabular-nums',
          size === 'sm' ? 'w-6 text-sm' : 'w-8',
        )}
        aria-live="polite"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <m.span
            key={value}
            initial={{ y: -12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            {value}
          </m.span>
        </AnimatePresence>
      </span>
      <button
        type="button"
        className={btn}
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={t('shop.stepper.increase')}
      >
        <Plus className="size-4" />
      </button>
    </div>
  )
}
