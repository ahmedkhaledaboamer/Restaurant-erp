import { type ClipboardEvent, type KeyboardEvent, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

interface OtpInputProps {
  value: string
  onChange: (value: string) => void
  /** Called once all digits are entered */
  onComplete?: (value: string) => void
  length?: number
  invalid?: boolean
  disabled?: boolean
  autoFocus?: boolean
}

/**
 * Six boxes with auto-advance, backspace to the previous box, arrow keys, paste of the whole
 * code, and `autocomplete="one-time-code"` so phones can fill it from the SMS.
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  length = 6,
  invalid,
  disabled,
  autoFocus,
}: OtpInputProps) {
  const { t } = useTranslation()
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const digits = Array.from({ length }, (_, i) => value[i] ?? '')
  const focus = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus()

  const commit = (next: string) => {
    const clean = next.replace(/\D/g, '').slice(0, length)
    onChange(clean)
    if (clean.length === length) onComplete?.(clean)
  }

  const setAt = (i: number, digit: string) => {
    const arr = digits.slice()
    arr[i] = digit
    commit(arr.join('').slice(0, length))
  }

  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    if (e.key === 'Backspace') {
      e.preventDefault()
      if (digits[i]) setAt(i, '')
      else if (i > 0) {
        setAt(i - 1, '')
        focus(i - 1)
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      focus(rtl ? i + 1 : i - 1)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      focus(rtl ? i - 1 : i + 1)
    }
  }

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '')
    if (!text) return
    e.preventDefault()
    commit(text)
    focus(Math.min(text.length, length - 1))
  }

  return (
    // Codes are always entered left-to-right, also in Arabic
    <div
      dir="ltr"
      className="flex justify-center gap-2"
      role="group"
      aria-label={t('shop.auth.codeLabel')}
    >
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          value={digit}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          pattern="\d*"
          maxLength={i === 0 ? length : 1}
          autoFocus={autoFocus && i === 0}
          disabled={disabled}
          aria-label={t('shop.auth.digit', { index: i + 1, total: length })}
          aria-invalid={invalid || undefined}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={onPaste}
          onChange={(e) => {
            const typed = e.target.value.replace(/\D/g, '')
            if (!typed) return
            // SMS autofill puts the whole code into the first box
            if (typed.length > 1) {
              commit(typed)
              focus(typed.length)
              return
            }
            setAt(i, typed)
            focus(i + 1)
          }}
          className={cn(
            'size-12 rounded-xl border-2 bg-card text-center text-xl font-semibold tabular-nums transition focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15 disabled:opacity-50 sm:size-14',
            invalid ? 'animate-shake border-destructive' : 'border-input',
          )}
        />
      ))}
    </div>
  )
}
