import type { SystemRoleKey } from '@/features/roles/schemas/role.schema'
import { ALL_PERMISSIONS, MODULE_MAP, type ModuleKey, type Permission, perm } from '@/lib/modules'

/** Every permission of a module (standard + special). */
const full = (...modules: ModuleKey[]): Permission[] =>
  modules.flatMap((m) => [
    ...MODULE_MAP[m].actions.map((a) => perm(m, a)),
    ...MODULE_MAP[m].special.map((s) => perm(m, s)),
  ])

const p = (module: ModuleKey, ...actions: string[]): Permission[] =>
  actions.map((a) => perm(module, a))

const MANAGER_EXCLUDED: Permission[] = [
  'roles.create',
  'roles.edit',
  'roles.delete',
  'users.delete',
  'accounting.closePeriod',
  'settings.edit',
]

export const ROLE_PERMISSIONS: Record<SystemRoleKey, Permission[]> = {
  owner: [...ALL_PERMISSIONS],
  manager: ALL_PERMISSIONS.filter((x) => !MANAGER_EXCLUDED.includes(x)),
  cashier: [
    ...p('dashboard', 'view'),
    ...p('pos', 'view', 'create', 'discount', 'openDrawer', 'pay', 'soldOut'),
    ...p('orders', 'view', 'create', 'edit'),
    ...p('tables', 'view'),
    ...p('customers', 'view', 'create'),
    ...p('loyalty', 'view'),
    ...p('reservations', 'view'),
  ],
  waiter: [
    ...p('pos', 'view', 'create'),
    ...p('tables', 'view', 'edit', 'transfer'),
    ...p('orders', 'view', 'create', 'edit'),
    ...p('reservations', 'view', 'create'),
    ...p('menu', 'view'),
    ...p('kds', 'view'),
  ],
  kitchen: [
    ...p('dashboard', 'view'),
    ...p('kds', 'view', 'edit', 'bump'),
    ...p('orders', 'view'),
    ...p('menu', 'view', 'recipes'),
    ...p('inventory', 'view', 'count', 'waste'),
  ],
  storekeeper: [
    ...p('dashboard', 'view'),
    ...p('inventory', 'view', 'create', 'edit', 'adjustStock', 'count', 'waste'),
    ...p('purchasing', 'view', 'create', 'edit'),
    ...full('suppliers'),
    ...p('menu', 'view'),
  ],
  accountant: [
    ...p('dashboard', 'view'),
    ...full('expenses', 'accounting', 'reports'),
    ...p('payroll', 'view', 'approve'),
    ...p('purchasing', 'view', 'approve'),
    ...p('suppliers', 'view'),
    ...p('orders', 'view'),
    ...p('audit', 'view', 'export'),
  ],
  driver: [...p('orders', 'view', 'edit'), ...p('customers', 'view'), ...p('attendance', 'view')],
}

/** A seeded custom role, to demonstrate non-system roles. */
export const SUPERVISOR_PERMISSIONS: Permission[] = [
  ...ROLE_PERMISSIONS.cashier,
  ...p('orders', 'void', 'refund'),
  ...p('pos', 'voidItem', 'refund', 'approve'),
  ...p('attendance', 'view', 'approve'),
  ...p('employees', 'view'),
  ...p('users', 'view'),
]
