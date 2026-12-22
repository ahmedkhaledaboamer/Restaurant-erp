import { Link, useRouterState } from '@tanstack/react-router'
import { Palette, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { toggleSidebar } from '@/app/ui-slice'
import { Logo } from '@/components/shared/logo'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { isNavItemActive, NAV_GROUPS, type NavItem } from './nav-config'

function NavLink({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem
  collapsed: boolean
  onNavigate?: () => void
}) {
  const { t } = useTranslation()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const permissions = useAppSelector((s) => s.auth.permissions)
  const active = isNavItemActive(item, pathname)
  const isRtl = useAppSelector((s) => s.ui.language) === 'ar'
  const label = t(item.label)

  const link = (
    <Link
      to={item.resolveTo?.(permissions) ?? item.to}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium text-sidebar-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/40',
        active && 'bg-sidebar-accent text-sidebar-accent-foreground',
        collapsed && 'justify-center px-0',
      )}
    >
      {active && (
        <span
          className="absolute inset-y-2 start-0 w-[3px] rounded-e-full bg-primary"
          aria-hidden
        />
      )}
      <item.icon
        className={cn(
          'size-[18px] shrink-0 transition-colors',
          active ? 'text-primary' : 'text-sidebar-muted group-hover:text-sidebar-accent-foreground',
        )}
        strokeWidth={active ? 2.2 : 1.9}
      />
      {!collapsed && (
        <>
          <span className="truncate">{label}</span>
          {item.soon && (
            <span className="ms-auto rounded border border-sidebar-border px-1.5 py-px text-[10px] font-medium text-sidebar-muted">
              {t('common.soon')}
            </span>
          )}
        </>
      )}
    </Link>
  )

  return collapsed ? (
    <SimpleTooltip
      label={item.soon ? `${label} · ${t('common.soon')}` : label}
      side={isRtl ? 'left' : 'right'}
    >
      {link}
    </SimpleTooltip>
  ) : (
    link
  )
}

export function SidebarNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const { t } = useTranslation()
  const can = usePermissions()
  return (
    <nav aria-label={t('nav.main')} className="flex flex-col gap-4 px-3 py-3">
      {NAV_GROUPS.map((group) => {
        const items = group.items.filter((i) => can(i.permission, i.mode))
        if (items.length === 0) return null
        return (
          <div key={group.key} className="flex flex-col gap-0.5">
            {collapsed ? (
              <div className="mx-auto mb-1 h-px w-6 bg-sidebar-border first:hidden" aria-hidden />
            ) : (
              <p className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
                {t(`nav.groups.${group.key}`)}
              </p>
            )}
            {items.map((item) => (
              <NavLink key={item.key} item={item} collapsed={collapsed} onNavigate={onNavigate} />
            ))}
          </div>
        )
      })}
    </nav>
  )
}

export function AppSidebar() {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed)
  const isRtl = useAppSelector((s) => s.ui.language) === 'ar'
  const CollapseIcon = collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <aside
      data-tour="nav"
      className={cn(
        'fixed inset-y-0 start-0 z-30 hidden flex-col border-e border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out lg:flex',
        collapsed ? 'w-[var(--sidebar-width-collapsed)]' : 'w-[var(--sidebar-width)]',
      )}
    >
      <div
        className={cn(
          'flex h-[var(--topbar-height)] shrink-0 items-center border-b border-sidebar-border',
          collapsed ? 'justify-center px-2' : 'px-4',
        )}
      >
        <Link
          to="/"
          className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <Logo collapsed={collapsed} />
        </Link>
      </div>

      <div className="scrollbar-none flex-1 overflow-y-auto overflow-x-hidden">
        <SidebarNav collapsed={collapsed} />
      </div>

      <div
        className={cn(
          'flex shrink-0 gap-1 border-t border-sidebar-border p-3',
          collapsed ? 'flex-col items-center' : 'items-center',
        )}
      >
        <SimpleTooltip
          label={t('nav.design')}
          side={isRtl ? 'left' : 'right'}
          disabled={!collapsed}
        >
          <Link
            to="/design"
            className={cn(
              'flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&.active]:text-primary',
              collapsed ? 'w-9 justify-center px-0' : 'flex-1',
            )}
          >
            <Palette className="size-[18px] shrink-0 text-sidebar-muted" />
            {!collapsed && <span className="truncate">{t('nav.design')}</span>}
          </Link>
        </SimpleTooltip>
        <SimpleTooltip
          label={collapsed ? t('nav.expand') : t('nav.collapse')}
          side={isRtl ? 'left' : 'right'}
        >
          <button
            type="button"
            onClick={() => dispatch(toggleSidebar())}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}
            aria-expanded={!collapsed}
          >
            <CollapseIcon className="size-[18px] rtl:-scale-x-100" />
          </button>
        </SimpleTooltip>
      </div>
    </aside>
  )
}
