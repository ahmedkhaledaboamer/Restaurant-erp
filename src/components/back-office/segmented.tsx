import * as RadioGroupPrimitive from '@radix-ui/react-radio-group'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Compact single-choice control (arrow keys move between options). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'default',
  'aria-label': ariaLabel,
}: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string; icon?: LucideIcon }[]
  className?: string
  size?: 'sm' | 'default'
  'aria-label'?: string
}) {
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={(v) => onChange(v as T)}
      aria-label={ariaLabel}
      className={cn(
        'inline-flex max-w-full overflow-x-auto rounded-lg border bg-muted/60 p-0.5 [scrollbar-width:none]',
        className,
      )}
    >
      {options.map((o) => (
        <RadioGroupPrimitive.Item
          key={o.value}
          value={o.value}
          className={cn(
            'inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 data-[state=checked]:bg-card data-[state=checked]:text-foreground data-[state=checked]:shadow-soft [&_svg]:size-4',
            size === 'sm' ? 'h-7 text-xs' : 'h-8 text-sm',
          )}
        >
          {o.icon && <o.icon aria-hidden />}
          {o.label}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  )
}
