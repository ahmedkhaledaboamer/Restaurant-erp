import { useEffect, useState } from 'react'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'

/** Current time + date in Asia/Dubai. */
export function LiveClock({ className, large }: { className?: string; large?: boolean }) {
  const { time, date } = useLocale()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(id)
  }, [])
  return (
    <div className={cn('leading-tight', className)}>
      <p
        className={cn('font-semibold tracking-tight', large ? 'text-6xl sm:text-7xl' : 'text-sm')}
        dir="ltr"
      >
        {time(now)}
      </p>
      <p className={cn('text-muted-foreground', large ? 'mt-2 text-base' : 'text-xs')}>
        {date(now)}
      </p>
    </div>
  )
}
