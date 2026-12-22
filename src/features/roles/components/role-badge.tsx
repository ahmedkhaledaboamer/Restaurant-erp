import { cn } from '@/lib/utils'
import type { RoleColor } from '../schemas/role.schema'

/** Static class map (kept literal so Tailwind can see every class). */
export const ROLE_COLOR_CLASSES: Record<RoleColor, { badge: string; dot: string; soft: string }> = {
  orange: {
    badge: 'border-orange-500/20 bg-orange-500/10 text-orange-700 dark:text-orange-300',
    dot: 'bg-orange-500',
    soft: 'bg-orange-500/10 text-orange-600 dark:text-orange-300',
  },
  violet: {
    badge: 'border-violet-500/20 bg-violet-500/10 text-violet-700 dark:text-violet-300',
    dot: 'bg-violet-500',
    soft: 'bg-violet-500/10 text-violet-600 dark:text-violet-300',
  },
  emerald: {
    badge: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    soft: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  },
  blue: {
    badge: 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-300',
    dot: 'bg-blue-500',
    soft: 'bg-blue-500/10 text-blue-600 dark:text-blue-300',
  },
  rose: {
    badge: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-500',
    soft: 'bg-rose-500/10 text-rose-600 dark:text-rose-300',
  },
  amber: {
    badge: 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    dot: 'bg-amber-500',
    soft: 'bg-amber-500/10 text-amber-600 dark:text-amber-300',
  },
  cyan: {
    badge: 'border-cyan-500/20 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
    dot: 'bg-cyan-500',
    soft: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-300',
  },
  slate: {
    badge: 'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:text-slate-300',
    dot: 'bg-slate-500',
    soft: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
  },
  lime: {
    badge: 'border-lime-500/25 bg-lime-500/10 text-lime-700 dark:text-lime-300',
    dot: 'bg-lime-500',
    soft: 'bg-lime-500/10 text-lime-700 dark:text-lime-300',
  },
  fuchsia: {
    badge: 'border-fuchsia-500/20 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300',
    dot: 'bg-fuchsia-500',
    soft: 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300',
  },
}

export function RoleBadge({
  color,
  name,
  className,
}: {
  color: RoleColor
  name: string
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium',
        ROLE_COLOR_CLASSES[color].badge,
        className,
      )}
    >
      <span
        className={cn('size-1.5 shrink-0 rounded-full', ROLE_COLOR_CLASSES[color].dot)}
        aria-hidden
      />
      <span className="truncate">{name}</span>
    </span>
  )
}
