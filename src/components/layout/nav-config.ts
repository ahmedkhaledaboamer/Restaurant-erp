import {
  CalendarDays,
  ChefHat,
  HandPlatter,
  MapPinCheck,
  Megaphone,
  MessageSquareQuote,
  Plane,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { PermissionCheck, PermissionMode } from '@/hooks/use-permission'
import { MODULE_GROUPS, MODULE_MAP, type ModuleGroup, type ModuleKey } from '@/lib/modules'

export interface NavItem {
  key: string
  /** i18n key */
  label: string
  to: string
  icon: LucideIcon
  permission: PermissionCheck
  mode?: PermissionMode
  /** Coming in a later phase */
  soon?: boolean
  /** Additional paths that mark this item active */
  activePaths?: string[]
  /** Pick the target path from the user's permissions */
  resolveTo?: (permissions: readonly string[]) => string
}

export interface NavGroup {
  key: ModuleGroup
  items: NavItem[]
}

const moduleItem = (key: ModuleKey, to: string): NavItem => ({
  key,
  label: `nav.${key}`,
  to,
  icon: MODULE_MAP[key].icon,
  permission: `${key}.view`,
  soon: !MODULE_MAP[key].available,
})

/** Sidebar navigation for ALL modules (later phases show a "Coming soon" page). */
const ITEMS: Record<ModuleGroup, NavItem[]> = {
  overview: [moduleItem('dashboard', '/dashboard')],
  operations: [
    moduleItem('pos', '/pos'),
    moduleItem('tables', '/tables'),
    {
      key: 'waiter',
      label: 'nav.waiter',
      to: '/waiter',
      icon: HandPlatter,
      permission: ['tables.view', 'pos.create'],
    },
    moduleItem('kds', '/kds'),
    moduleItem('orders', '/orders'),
    { key: 'shifts', label: 'nav.shifts', to: '/shifts', icon: Wallet, permission: 'pos.pay' },
    moduleItem('reservations', '/reservations'),
  ],
  menuStock: [
    moduleItem('menu', '/menu-management'),
    {
      key: 'recipes',
      label: 'nav.recipes',
      to: '/recipes',
      icon: ChefHat,
      permission: 'menu.view',
    },
    moduleItem('inventory', '/inventory'),
    moduleItem('purchasing', '/purchasing'),
    moduleItem('suppliers', '/suppliers'),
  ],
  customers: [
    moduleItem('customers', '/customers'),
    moduleItem('loyalty', '/loyalty'),
    {
      key: 'marketing',
      label: 'nav.marketing',
      to: '/marketing',
      icon: Megaphone,
      permission: ['customers.view', 'loyalty.view'],
      mode: 'any',
    },
    {
      key: 'reviews',
      label: 'nav.reviews',
      to: '/reviews',
      icon: MessageSquareQuote,
      permission: 'customers.view',
    },
  ],
  people: [
    moduleItem('employees', '/employees'),
    {
      key: 'scheduling',
      label: 'nav.scheduling',
      to: '/scheduling',
      icon: CalendarDays,
      permission: 'attendance.view',
    },
    moduleItem('attendance', '/attendance'),
    {
      key: 'leaves',
      label: 'nav.leaves',
      to: '/leaves',
      icon: Plane,
      permission: ['attendance.view', 'employees.view'],
      mode: 'any',
    },
    moduleItem('payroll', '/payroll'),
    {
      key: 'checkIn',
      label: 'nav.checkIn',
      to: '/check-in',
      icon: MapPinCheck,
      permission: ['attendance.view', 'orders.view', 'dashboard.view'],
      mode: 'any',
    },
  ],
  finance: [
    moduleItem('expenses', '/expenses'),
    moduleItem('accounting', '/accounting'),
    moduleItem('reports', '/reports'),
  ],
  administration: [
    {
      key: 'usersRoles',
      label: 'nav.usersRoles',
      to: '/users',
      icon: MODULE_MAP.users.icon,
      permission: ['users.view', 'roles.view'],
      mode: 'any',
      activePaths: ['/users', '/roles'],
      resolveTo: (p) => (p.includes('users.view') ? '/users' : '/roles'),
    },
    { ...moduleItem('audit', '/audit-log'), label: 'nav.audit' },
    moduleItem('settings', '/settings'),
  ],
}

export const NAV_GROUPS: NavGroup[] = MODULE_GROUPS.map((key) => ({ key, items: ITEMS[key] }))

export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items)

/** Coming-soon modules, keyed by route path segment. */
export const COMING_SOON_MODULES = ALL_NAV_ITEMS.filter((i) => i.soon).map(
  (i) => i.key as ModuleKey,
)

/** True when `pathname` is the item's page or one of its sub-pages. */
export function isNavItemActive(item: NavItem, pathname: string) {
  const paths = [item.to, ...(item.activePaths ?? [])]
  return paths.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}
