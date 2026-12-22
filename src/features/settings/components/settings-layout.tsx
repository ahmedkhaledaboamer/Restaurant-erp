import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import {
  BellRing,
  Building2,
  DatabaseZap,
  Gauge,
  Gift,
  MapPinned,
  Palette,
  Printer,
  Receipt,
  ReceiptText,
  SlidersHorizontal,
  Store,
  Users,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/shared/page-header'
import { usePermissions, type PermissionCheck } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'

export type SettingsTabKey =
  | 'profile'
  | 'branches'
  | 'tax'
  | 'receipt'
  | 'channels'
  | 'delivery'
  | 'kitchen'
  | 'limits'
  | 'hr'
  | 'loyalty'
  | 'notifications'
  | 'appearance'
  | 'data'
  | 'preferences'

interface SettingsTab {
  key: SettingsTabKey
  icon: LucideIcon
  /** null = every signed-in user (personal preferences). */
  permission: PermissionCheck | null
}

export const SETTINGS_GROUPS: { key: string; tabs: SettingsTab[] }[] = [
  {
    key: 'business',
    tabs: [
      { key: 'profile', icon: Store, permission: 'settings.view' },
      { key: 'branches', icon: Building2, permission: 'settings.view' },
      { key: 'tax', icon: ReceiptText, permission: 'settings.view' },
      { key: 'receipt', icon: Receipt, permission: 'settings.view' },
    ],
  },
  {
    key: 'operations',
    tabs: [
      { key: 'channels', icon: Waypoints, permission: 'settings.view' },
      { key: 'delivery', icon: MapPinned, permission: 'settings.view' },
      { key: 'kitchen', icon: Printer, permission: 'settings.view' },
      { key: 'limits', icon: Gauge, permission: 'settings.view' },
    ],
  },
  {
    key: 'people',
    tabs: [
      { key: 'hr', icon: Users, permission: 'settings.view' },
      { key: 'loyalty', icon: Gift, permission: 'settings.view' },
    ],
  },
  {
    key: 'system',
    tabs: [
      { key: 'notifications', icon: BellRing, permission: 'settings.view' },
      { key: 'appearance', icon: Palette, permission: 'settings.view' },
      { key: 'data', icon: DatabaseZap, permission: 'settings.view' },
      { key: 'preferences', icon: SlidersHorizontal, permission: null },
    ],
  },
]

export const SETTINGS_TABS = SETTINGS_GROUPS.flatMap((group) => group.tabs)

const pathOf = (key: SettingsTabKey) => `/settings/${key}` as const

export function SettingsLayout() {
  const { t } = useTranslation()
  const can = usePermissions()
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  const groups = SETTINGS_GROUPS.map((group) => ({
    ...group,
    tabs: group.tabs.filter((tab) => tab.permission === null || can(tab.permission)),
  })).filter((group) => group.tabs.length > 0)
  const tabs = groups.flatMap((group) => group.tabs)
  const current = tabs.find((tab) => pathname.startsWith(pathOf(tab.key)))
  const pills = useRef<HTMLElement>(null)

  // Keep the active pill visible in the scrolling row (small screens)
  useEffect(() => {
    const row = pills.current
    const active = row?.querySelector<HTMLElement>('[aria-current=page]')
    if (!row || !active || row.scrollWidth <= row.clientWidth) return
    active.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [pathname])

  return (
    <>
      <PageHeader
        title={t('settings.title')}
        description={t('settings.description')}
        breadcrumbs={[
          { label: t('nav.groups.administration') },
          { label: t('settings.title'), to: '/settings' },
          ...(current ? [{ label: t(`settings.tabs.${current.key}`) }] : []),
        ]}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)]">
        {/* Small screens: one scrollable row of pills. */}
        <nav
          ref={pills}
          className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden"
          aria-label={t('settings.title')}
        >
          {tabs.map((tab) => {
            const active = tab === current
            return (
              <Link
                key={tab.key}
                to={pathOf(tab.key)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground',
                  active && 'border-primary/40 bg-primary/10 text-primary hover:text-primary',
                )}
              >
                <tab.icon className="size-4" aria-hidden />
                {t(`settings.tabs.${tab.key}`)}
              </Link>
            )
          })}
        </nav>

        {/* Large screens: grouped, sticky list. */}
        <nav
          className="sticky top-20 hidden space-y-5 self-start lg:block"
          aria-label={t('settings.title')}
        >
          {groups.map((group) => (
            <div key={group.key} className="space-y-1">
              <p className="px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t(`settings.groups.${group.key}`)}
              </p>
              {group.tabs.map((tab) => {
                const active = tab === current
                return (
                  <Link
                    key={tab.key}
                    to={pathOf(tab.key)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
                      active && 'bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary',
                    )}
                  >
                    <tab.icon className="size-4 shrink-0" aria-hidden />
                    <span className="truncate">{t(`settings.tabs.${tab.key}`)}</span>
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </>
  )
}
