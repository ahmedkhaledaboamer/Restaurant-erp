import { Check, Delete } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

interface PinPadProps {
  /** Known PIN length → auto-submits when complete. Unknown → shows a ✓ key. */
  length?: number
  minLength?: number
  maxLength?: number
  onComplete: (pin: string) => void
  loading?: boolean
  /** Changing this value (e.g. a counter) triggers the error shake and clears the PIN */
  errorKey?: number
  error?: string | null
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

/** Touch-friendly PIN pad with physical keyboard support. */
export function PinPad({
  length,
  minLength = 4,
  maxLength = 6,
  onComplete,
  loading,
  errorKey = 0,
  error,
}: PinPadProps) {
  const { t } = useTranslation()
  const [pin, setPinState] = useState('')
  const pinRef = useRef('')
  const [shake, setShake] = useState(false)
  const max = length ?? maxLength

  const setPin = useCallback((value: string) => {
    pinRef.current = value
    setPinState(value)
  }, [])

  useEffect(() => {
    if (!errorKey) return
    setShake(true)
    setPin('')
    const id = setTimeout(() => setShake(false), 450)
    return () => clearTimeout(id)
  }, [errorKey, setPin])

  const submit = useCallback(
    (value: string) => {
      if (value.length >= minLength && !loading) onComplete(value)
    },
    [minLength, loading, onComplete],
  )

  const press = useCallback(
    (digit: string) => {
      if (loading) return
      const prev = pinRef.current
      if (prev.length >= max) return
      const next = prev + digit
      setPin(next)
      if (length && next.length === length) setTimeout(() => submit(next), 120)
    },
    [loading, max, length, submit, setPin],
  )

  const backspace = useCallback(() => {
    if (!loading) setPin(pinRef.current.slice(0, -1))
  }, [loading, setPin])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') backspace()
      else if (e.key === 'Escape') setPin('')
      else if (e.key === 'Enter' && !length) submit(pinRef.current)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press, backspace, submit, setPin, length])

  const slots =
    length ?? Math.max(minLength, Math.min(pin.length + (pin.length < max ? 1 : 0), max))

  const keyClass =
    'grid h-16 w-16 select-none place-items-center rounded-2xl text-2xl font-medium transition-all active:scale-95 disabled:opacity-40 sm:h-[72px] sm:w-[72px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50'

  return (
    <div className="flex flex-col items-center gap-6">
      <div
        className={cn('flex h-6 items-center justify-center gap-3', shake && 'animate-shake')}
        role="status"
        aria-live="polite"
        aria-label={t('auth.pin.entered', { count: pin.length })}
        dir="ltr"
      >
        {Array.from({ length: slots }).map((_, i) => (
          <span
            key={i}
            className={cn(
              'size-3.5 rounded-full border-2 transition-all duration-150',
              i < pin.length
                ? error && shake
                  ? 'scale-110 border-destructive bg-destructive'
                  : 'scale-110 border-primary bg-primary'
                : 'border-muted-foreground/30',
            )}
          />
        ))}
      </div>

      <p
        className={cn(
          'h-5 text-sm font-medium text-destructive transition-opacity',
          error ? 'opacity-100' : 'opacity-0',
        )}
        role="alert"
      >
        {error}
      </p>

      <div className="grid grid-cols-3 gap-3 sm:gap-4" dir="ltr">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            disabled={loading}
            className={cn(keyClass, 'border bg-card shadow-soft hover:bg-accent')}
          >
            {k}
          </button>
        ))}
        {length ? (
          <button
            type="button"
            onClick={() => setPin('')}
            disabled={loading || pin.length === 0}
            className={cn(keyClass, 'text-sm text-muted-foreground hover:bg-accent')}
          >
            {t('auth.pin.clear')}
          </button>
        ) : (
          <button
            type="button"
            onClick={backspace}
            disabled={loading || pin.length === 0}
            className={cn(keyClass, 'text-muted-foreground hover:bg-accent')}
            aria-label={t('auth.pin.backspace')}
          >
            <Delete className="size-6" />
          </button>
        )}
        <button
          type="button"
          onClick={() => press('0')}
          disabled={loading}
          className={cn(keyClass, 'border bg-card shadow-soft hover:bg-accent')}
        >
          0
        </button>
        {length ? (
          <button
            type="button"
            onClick={backspace}
            disabled={loading || pin.length === 0}
            className={cn(keyClass, 'text-muted-foreground hover:bg-accent')}
            aria-label={t('auth.pin.backspace')}
          >
            <Delete className="size-6" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => submit(pin)}
            disabled={loading || pin.length < minLength}
            className={cn(
              keyClass,
              'bg-primary text-primary-foreground shadow-soft hover:bg-primary/90',
            )}
            aria-label={t('auth.pin.submit')}
          >
            {loading ? (
              <span className="size-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <Check className="size-7" />
            )}
          </button>
        )}
      </div>
    </div>
  )
}
