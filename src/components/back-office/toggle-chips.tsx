import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Multi-select as toggle chips (tags, allergens, weekdays, branches). */
export function ToggleChips<T extends string | number>({
  value,
  onChange,
  options,
  disabled,
  'aria-label': ariaLabel,
}: {
  value: T[]
  onChange: (next: T[]) => void
  options: { value: T; label: string }[]
  disabled?: boolean
  'aria-label'?: string
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.value)
        return (
          <button
            key={String(o.value)}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50',
              on
                ? 'border-primary/40 bg-primary/10 text-primary'
                : 'bg-card text-muted-foreground hover:text-foreground',
            )}
          >
            {on && <Check className="size-3.5" aria-hidden />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
