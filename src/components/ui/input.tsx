import * as React from 'react'
import { cn } from '@/lib/utils'

export const inputBase =
  'flex h-9 w-full rounded-lg border border-input bg-card px-3 py-1 text-sm shadow-soft transition-[color,box-shadow,border-color] placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/15 file:border-0 file:bg-transparent file:text-sm file:font-medium'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Icon or text rendered inside the field at the start (logical: left in LTR, right in RTL) */
  leading?: React.ReactNode
  /** Icon/button rendered inside the field at the end */
  trailing?: React.ReactNode
  containerClassName?: string
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, leading, trailing, containerClassName, ...props }, ref) => {
    const input = (
      <input
        type={type}
        ref={ref}
        className={cn(inputBase, leading && 'ps-9', trailing && 'pe-10', className)}
        {...props}
      />
    )
    if (!leading && !trailing) return input
    // The adornments follow the field's own direction: an LTR field (email, PIN, phone) on an
    // RTL page keeps its icon on the same side as its padding, so typed text never runs under it.
    return (
      <div dir={props.dir} className={cn('relative w-full', containerClassName)}>
        {leading && (
          <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground [&_svg]:size-4">
            {leading}
          </span>
        )}
        {input}
        {trailing && (
          <span className="absolute inset-y-0 end-0 flex items-center pe-1.5 text-muted-foreground [&_svg]:size-4">
            {trailing}
          </span>
        )}
      </div>
    )
  },
)
Input.displayName = 'Input'

export { Input }
