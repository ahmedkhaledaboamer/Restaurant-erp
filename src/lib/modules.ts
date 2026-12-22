import {
  Armchair,
  BadgeDollarSign,
  BarChart3,
  BookOpenText,
  Boxes,
  CalendarCheck2,
  ChefHat,
  Clock4,
  Gift,
  Landmark,
  LayoutDashboard,
  type LucideIcon,
  MonitorSmartphone,
  ReceiptText,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  UserRound,
  Users,
  UsersRound,
  Wallet,
} from 'lucide-react'

/**
 * Single source of truth for application modules.
 * Drives: sidebar navigation, command palette, coming-soon pages and the permission matrix.
 */

export const STANDARD_ACTIONS = ['view', 'create', 'edit', 'delete', 'approve'] as const
export type StandardAction = (typeof STANDARD_ACTIONS)[number]

export type ModuleGroup =
  'overview' | 'operations' | 'menuStock' | 'customers' | 'people' | 'finance' | 'administration'

export const MODULE_GROUPS: ModuleGroup[] = [
  'overview',
  'operations',
  'menuStock',
  'customers',
  'people',
  'finance',
  'administration',
]

export type ModuleKey =
  | 'dashboard'
  | 'pos'
  | 'tables'
  | 'kds'
  | 'orders'
  | 'reservations'
  | 'menu'
  | 'inventory'
  | 'purchasing'
  | 'suppliers'
  | 'customers'
  | 'loyalty'
  | 'employees'
  | 'attendance'
  | 'payroll'
  | 'expenses'
  | 'accounting'
  | 'reports'
  | 'users'
  | 'roles'
  | 'audit'
  | 'settings'

export interface ModuleDef {
  key: ModuleKey
  group: ModuleGroup
  icon: LucideIcon
  /** Standard CRUD/approve actions that apply to this module */
  actions: StandardAction[]
  /** Special, module-specific permissions (e.g. orders.void) */
  special: string[]
  /** Built in the current phase? Others render a "Coming soon" page. */
  available: boolean
}

const ALL: StandardAction[] = ['view', 'create', 'edit', 'delete']

export const MODULES: ModuleDef[] = [
  {
    key: 'dashboard',
    group: 'overview',
    icon: LayoutDashboard,
    actions: ['view'],
    special: [],
    available: true,
  },

  {
    key: 'pos',
    group: 'operations',
    icon: MonitorSmartphone,
    actions: ['view', 'create', 'approve'],
    special: ['discount', 'voidItem', 'refund', 'openDrawer', 'pay', 'soldOut'],
    available: true,
  },
  {
    key: 'tables',
    group: 'operations',
    icon: Armchair,
    actions: ALL,
    special: ['transfer'],
    available: true,
  },
  {
    key: 'kds',
    group: 'operations',
    icon: ChefHat,
    actions: ['view', 'edit'],
    special: ['bump'],
    available: true,
  },
  {
    key: 'orders',
    group: 'operations',
    icon: ReceiptText,
    actions: ALL,
    special: ['void', 'refund'],
    available: true,
  },
  {
    key: 'reservations',
    group: 'operations',
    icon: CalendarCheck2,
    actions: ALL,
    special: [],
    available: true,
  },

  {
    key: 'menu',
    group: 'menuStock',
    icon: BookOpenText,
    actions: [...ALL, 'approve'],
    special: ['changePrice', 'recipes'],
    available: true,
  },
  {
    key: 'inventory',
    group: 'menuStock',
    icon: Boxes,
    actions: [...ALL, 'approve'],
    special: ['adjustStock', 'count', 'waste'],
    available: true,
  },
  {
    key: 'purchasing',
    group: 'menuStock',
    icon: ShoppingCart,
    actions: [...ALL, 'approve'],
    special: [],
    available: true,
  },
  {
    key: 'suppliers',
    group: 'menuStock',
    icon: Truck,
    actions: ALL,
    special: [],
    available: true,
  },

  {
    key: 'customers',
    group: 'customers',
    icon: UserRound,
    actions: ALL,
    special: ['export'],
    available: true,
  },
  {
    key: 'loyalty',
    group: 'customers',
    icon: Gift,
    actions: ALL,
    special: ['adjustPoints'],
    available: true,
  },

  {
    key: 'employees',
    group: 'people',
    icon: UsersRound,
    actions: ALL,
    special: [],
    available: true,
  },
  {
    key: 'attendance',
    group: 'people',
    icon: Clock4,
    actions: ['view', 'create', 'edit', 'approve'],
    special: [],
    available: true,
  },
  {
    key: 'payroll',
    group: 'people',
    icon: Wallet,
    actions: ['view', 'create', 'edit', 'approve'],
    special: [],
    available: true,
  },

  {
    key: 'expenses',
    group: 'finance',
    icon: BadgeDollarSign,
    actions: [...ALL, 'approve'],
    special: [],
    available: true,
  },
  {
    key: 'accounting',
    group: 'finance',
    icon: Landmark,
    actions: [...ALL, 'approve'],
    special: ['closePeriod'],
    available: true,
  },
  {
    key: 'reports',
    group: 'finance',
    icon: BarChart3,
    actions: ['view'],
    special: ['export'],
    available: true,
  },

  {
    key: 'users',
    group: 'administration',
    icon: Users,
    actions: ALL,
    special: ['resetPin'],
    available: true,
  },
  {
    key: 'roles',
    group: 'administration',
    icon: ShieldCheck,
    actions: ALL,
    special: [],
    available: true,
  },
  {
    key: 'audit',
    group: 'administration',
    icon: ScrollText,
    actions: ['view'],
    special: ['export'],
    available: true,
  },
  {
    key: 'settings',
    group: 'administration',
    icon: Settings,
    actions: ['view', 'edit'],
    special: [],
    available: true,
  },
]

export const MODULE_MAP = Object.fromEntries(MODULES.map((m) => [m.key, m])) as Record<
  ModuleKey,
  ModuleDef
>

/** A permission is `<module>.<action>`, e.g. `users.create`, `orders.void`. */
export type Permission = `${ModuleKey}.${string}`

export const perm = (module: ModuleKey, action: string): Permission => `${module}.${action}`

/** Every permission that exists in the system. */
export const ALL_PERMISSIONS: Permission[] = MODULES.flatMap((m) => [
  ...m.actions.map((a) => perm(m.key, a)),
  ...m.special.map((s) => perm(m.key, s)),
])
