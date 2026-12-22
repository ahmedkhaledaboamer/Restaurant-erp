import { cn } from '@/lib/utils'

/** Shimmering placeholder. */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn(
        'relative overflow-hidden rounded-md bg-muted before:absolute before:inset-0 before:-translate-x-full before:animate-shimmer before:bg-gradient-to-r before:from-transparent before:via-foreground/[0.04] before:to-transparent dark:before:via-white/[0.05]',
        className,
      )}
      {...props}
    />
  )
}

export { Skeleton }
