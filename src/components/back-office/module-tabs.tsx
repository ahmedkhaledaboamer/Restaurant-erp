import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import { type PermissionCheck, usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'

export interface ModuleTab {
  key: string
  to: string
  label: string
  icon: LucideIcon
  permission?: PermissionCheck
  /** Small counter shown after the label (e.g. unread alerts) */
  badge?: number
}

/** Link-based sub-navigation under a page header (same look as Users & Roles). */
export function ModuleTabs({
  tabs,
  active,
  label,
}: {
  tabs: ModuleTab[]
  active: string
  label: string
}) {
  const can = usePermissions()
  const visible = tabs.filter((tab) => !tab.permission || can(tab.permission, 'any'))
  if (visible.length < 2) return null

  return (
    <nav
      className="-mb-px flex h-10 gap-5 overflow-x-auto border-b [scrollbar-width:none]"
      aria-label={label}
    >
      {visible.map((tab) => (
        <Link
          key={tab.key}
          to={tab.to}
          aria-current={active === tab.key ? 'page' : undefined}
          className={cn(
            'relative flex shrink-0 items-center gap-2 px-0.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground',
            'after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full',
            active === tab.key && 'text-foreground after:bg-primary',
          )}
        >
          <tab.icon className="size-4" />
          {tab.label}
          {tab.badge ? (
            <span className="num rounded-full bg-destructive/10 px-1.5 text-[11px] font-semibold text-destructive">
              {tab.badge}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  )
}
