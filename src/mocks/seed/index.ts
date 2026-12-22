import { faker } from '@faker-js/faker/locale/en'
import type {
  AuditAction,
  AuditChange,
  AuditLog,
  AuditModule,
} from '@/features/audit-log/schemas/audit.schema'
import type { AppNotification } from '@/features/notifications/schemas/notification.schema'
import { SYSTEM_ROLE_KEYS } from '@/features/roles/schemas/role.schema'
import type { Branch } from '@/features/settings/schemas/settings.schema'
import type { Permission } from '@/lib/modules'
import { setDb, type MockDb, type RoleRecord, type UserRecord } from '../db'
import { finalizePeople } from '../people/payroll-runs'
import {
  BRANCH_FIXTURES,
  DEMO_ACCOUNTS,
  DEMO_PASSWORD,
  EXPENSE_CATEGORIES,
  FIRST_NAMES,
  INGREDIENTS,
  LAST_NAMES,
  MENU_ITEMS,
  PROFILE_FIXTURE,
  ROLE_FIXTURES,
  SUPPLIERS,
  USER_AGENTS,
  VOID_REASONS,
} from './fixtures'
import { createBackOffice } from './back-office'
import { createFinance } from './finance'
import { createMenu, createOffers } from './menu'
import { ROLE_PERMISSIONS, SUPERVISOR_PERMISSIONS } from './roles'
import { createOperations } from './operations'
import { createPeople } from './people'
import { createShop } from './storefront'
import { defaultSystemConfig } from '@/features/settings/schemas/system-config.schema'

const DAY = 86_400_000
const iso = (ms: number) => new Date(ms).toISOString()
const UAE_MOBILE_PREFIXES = ['50', '52', '54', '55', '56', '58']

export function createSeed(version: number): MockDb {
  faker.seed(20251220)
  const now = Date.now()
  const yearAgo = iso(now - 380 * DAY)

  /* ─── Branches ─────────────────────────────────────────────────────── */
  const branches: Branch[] = BRANCH_FIXTURES.map((b) => ({
    ...b,
    id: `br_${b.code.toLowerCase().replace('-', '')}`,
    createdAt: yearAgo,
    updatedAt: yearAgo,
  }))
  const branchByCode = new Map(branches.map((b) => [b.code, b.id]))
  const activeBranchIds = branches.filter((b) => b.status === 'active').map((b) => b.id)

  /* ─── Roles ────────────────────────────────────────────────────────── */
  const roles: RoleRecord[] = [
    ...SYSTEM_ROLE_KEYS.map((key) => ({
      id: `role_${key}`,
      key,
      ...ROLE_FIXTURES[key],
      isSystem: true,
      permissions: ROLE_PERMISSIONS[key],
      createdAt: yearAgo,
      updatedAt: yearAgo,
    })),
    {
      id: 'role_supervisor',
      key: null,
      nameEn: 'Shift Supervisor',
      nameAr: 'مشرف الوردية',
      description: 'Cashier rights plus voids, refunds and attendance approval during a shift.',
      color: 'lime',
      isSystem: false,
      permissions: SUPERVISOR_PERMISSIONS,
      createdAt: iso(now - 120 * DAY),
      updatedAt: iso(now - 20 * DAY),
    },
  ]

  /* ─── Users ────────────────────────────────────────────────────────── */
  const users: UserRecord[] = DEMO_ACCOUNTS.map((a, i) => ({
    id: `usr_${a.role}`,
    name: a.name,
    email: a.email,
    phone: a.phone,
    roleId: `role_${a.role}`,
    branchIds:
      a.branchCodes === 'all'
        ? branches.map((b) => b.id)
        : a.branchCodes.map((c) => branchByCode.get(c)!),
    language: 'en',
    status: 'active',
    avatarUrl: null,
    hasPin: true,
    pin: a.pin,
    password: DEMO_PASSWORD,
    lastLoginAt: iso(now - (i + 1) * 3_600_000 * faker.number.float({ min: 0.5, max: 9 })),
    createdAt: yearAgo,
    updatedAt: iso(now - faker.number.int({ min: 5, max: 90 }) * DAY),
  }))

  const roleWeights: { value: string; weight: number }[] = [
    { value: 'role_waiter', weight: 14 },
    { value: 'role_kitchen', weight: 10 },
    { value: 'role_cashier', weight: 8 },
    { value: 'role_driver', weight: 6 },
    { value: 'role_storekeeper', weight: 3 },
    { value: 'role_manager', weight: 3 },
    { value: 'role_accountant', weight: 2 },
    { value: 'role_supervisor', weight: 4 },
  ]
  const usedEmails = new Set(users.map((u) => u.email))

  for (let i = 0; i < 52; i++) {
    const first = faker.helpers.arrayElement(FIRST_NAMES)
    const last = faker.helpers.arrayElement(LAST_NAMES)
    let email = `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, '') + '@apexaora.ae'
    let n = 2
    while (usedEmails.has(email)) email = email.replace(/(\d*)@/, `${n++}@`)
    usedEmails.add(email)

    const createdAt = now - faker.number.int({ min: 10, max: 400 }) * DAY
    const loginBucket = faker.number.float({ min: 0, max: 1 })
    const lastLoginAt =
      loginBucket < 0.1
        ? null
        : loginBucket < 0.2
          ? iso(faker.date.between({ from: now - 120 * DAY, to: now - 31 * DAY }).getTime())
          : iso(faker.date.between({ from: now - 30 * DAY, to: now - 600_000 }).getTime())
    const hasPin = faker.datatype.boolean({ probability: 0.9 })

    users.push({
      id: `usr_${faker.string.alphanumeric({ length: 8, casing: 'lower' })}`,
      name: `${first} ${last}`,
      email,
      phone: `+971${faker.helpers.arrayElement(UAE_MOBILE_PREFIXES)}${faker.string.numeric(7)}`,
      roleId: faker.helpers.weightedArrayElement(roleWeights),
      branchIds: faker.helpers.arrayElements(activeBranchIds, {
        min: 1,
        max: faker.datatype.boolean({ probability: 0.8 }) ? 1 : 2,
      }),
      language: faker.datatype.boolean({ probability: 0.3 }) ? 'ar' : 'en',
      status: faker.datatype.boolean({ probability: 0.86 }) ? 'active' : 'inactive',
      avatarUrl: null,
      hasPin,
      pin: hasPin ? faker.string.numeric(faker.helpers.arrayElement([4, 4, 4, 6])) : null,
      password: DEMO_PASSWORD,
      lastLoginAt: lastLoginAt && new Date(lastLoginAt).getTime() > createdAt ? lastLoginAt : null,
      createdAt: iso(createdAt),
      updatedAt: iso(createdAt + faker.number.int({ min: 0, max: 9 }) * DAY),
    })
  }

  const profile = structuredClone(PROFILE_FIXTURE)
  const menu = createMenu(now)
  const storefront = createShop({ now, branches, items: menu.items, settings: profile })
  const operations = createOperations({
    now,
    branches,
    users,
    items: menu.items,
    settings: profile,
    tables: storefront.shop.tables,
    areas: storefront.areas,
    zones: storefront.shop.zones,
    startNumber: storefront.shop.nextOrderNumber,
  })
  storefront.shop.nextOrderNumber = operations.nextNumber
  const orders = [...storefront.orders, ...operations.orders].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )
  const backOffice = createBackOffice({
    now,
    branches,
    categories: menu.categories,
    items: menu.items,
    users,
    orders,
  })

  const people = createPeople({
    now,
    branches,
    users,
    customers: storefront.shop.customers,
    promos: storefront.shop.promos,
    tables: storefront.shop.tables,
    areas: storefront.areas,
  })

  const result: MockDb = {
    version,
    users,
    roles,
    branches,
    audit: [...createAuditLog(users, roles, now), ...backOffice.audit].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    ),
    profile,
    notifications: createNotifications(now),
    menu: { ...menu, offers: createOffers() },
    shop: storefront.shop,
    orders,
    ops: operations.ops,
    bo: backOffice.bo,
    people,
    fin: createFinance({
      now,
      branches,
      items: menu.items,
      orders,
      ops: operations.ops,
      bo: backOffice.bo,
      profile,
      userIds: users.map((u) => u.id),
    }),

    config: defaultSystemConfig(new Date(now).toISOString()),
  }
  // Paid payroll runs and document alerts are computed by the HR read model, which reads `db`
  setDb(result)
  finalizePeople(now)
  return result
}

/* ─── Audit log ─────────────────────────────────────────────────────────── */

interface AuditTemplate {
  module: AuditModule
  action: AuditAction
  weight: number
  /** permission the actor must hold (keeps the data believable) */
  requires?: Permission
  build: () => { record: AuditLog['record']; changes: AuditChange[] }
}

const money = (min: number, max: number) => faker.number.float({ min, max, fractionDigits: 2 })
const orderNo = () => `#${faker.number.int({ min: 10240, max: 18999 })}`

const TEMPLATES: AuditTemplate[] = [
  { module: 'auth', action: 'login', weight: 18, build: () => ({ record: null, changes: [] }) },
  { module: 'auth', action: 'logout', weight: 9, build: () => ({ record: null, changes: [] }) },
  {
    module: 'auth',
    action: 'loginFailed',
    weight: 3,
    build: () => ({ record: null, changes: [] }),
  },
  {
    module: 'orders',
    action: 'voided',
    weight: 6,
    requires: 'orders.void',
    build: () => {
      const no = orderNo()
      return {
        record: { id: `ord_${no.slice(1)}`, label: `Order ${no}` },
        changes: [
          { field: 'status', before: 'open', after: 'voided' },
          { field: 'voidReason', before: null, after: faker.helpers.arrayElement(VOID_REASONS) },
          { field: 'total', before: money(40, 480), after: 0 },
        ],
      }
    },
  },
  {
    module: 'orders',
    action: 'refunded',
    weight: 4,
    requires: 'orders.refund',
    build: () => {
      const no = orderNo()
      const amount = money(18, 260)
      return {
        record: { id: `ord_${no.slice(1)}`, label: `Order ${no}` },
        changes: [
          { field: 'status', before: 'paid', after: 'refunded' },
          { field: 'refundAmount', before: 0, after: amount },
          {
            field: 'refundMethod',
            before: null,
            after: faker.helpers.arrayElement(['card', 'cash']),
          },
        ],
      }
    },
  },
  {
    module: 'orders',
    action: 'created',
    weight: 7,
    requires: 'orders.create',
    build: () => {
      const no = orderNo()
      return {
        record: { id: `ord_${no.slice(1)}`, label: `Order ${no}` },
        changes: [
          {
            field: 'type',
            before: null,
            after: faker.helpers.arrayElement(['dineIn', 'takeaway', 'delivery']),
          },
          { field: 'table', before: null, after: `T${faker.number.int({ min: 1, max: 32 })}` },
          { field: 'items', before: null, after: faker.number.int({ min: 1, max: 9 }) },
          { field: 'total', before: null, after: money(24, 620) },
        ],
      }
    },
  },
  {
    module: 'menu',
    action: 'updated',
    weight: 7,
    requires: 'menu.edit',
    build: () => {
      const item = faker.helpers.arrayElement(MENU_ITEMS)
      const priceChange = faker.datatype.boolean()
      return {
        record: { id: item.id, label: item.nameEn },
        changes: priceChange
          ? [
              {
                field: 'price',
                before: item.price,
                after: item.price + faker.helpers.arrayElement([-4, 2, 3, 5, 6]),
              },
            ]
          : [
              { field: 'isAvailable', before: true, after: false },
              { field: 'unavailableReason', before: null, after: 'Sold out' },
            ],
      }
    },
  },
  {
    module: 'menu',
    action: 'created',
    weight: 2,
    requires: 'menu.create',
    build: () => {
      const item = faker.helpers.arrayElement(MENU_ITEMS)
      return {
        record: { id: `${item.id}_v2`, label: `${item.nameEn} (Family)` },
        changes: [
          { field: 'name', before: null, after: `${item.nameEn} (Family)` },
          { field: 'price', before: null, after: item.price * 2 + 10 },
          {
            field: 'category',
            before: null,
            after: faker.helpers.arrayElement(['Mains', 'Grills', 'Desserts', 'Drinks']),
          },
        ],
      }
    },
  },
  {
    module: 'menu',
    action: 'deleted',
    weight: 1,
    requires: 'menu.delete',
    build: () => ({
      record: { id: 'itm_seasonal', label: 'Seasonal Mango Salad' },
      changes: [
        { field: 'name', before: 'Seasonal Mango Salad', after: null },
        { field: 'price', before: 32, after: null },
      ],
    }),
  },
  {
    module: 'inventory',
    action: 'updated',
    weight: 7,
    requires: 'inventory.edit',
    build: () => {
      const ing = faker.helpers.arrayElement(INGREDIENTS)
      const before = faker.number.int({ min: 20, max: 200 })
      return {
        record: { id: `inv_${ing.name.toLowerCase().replace(/\s+/g, '_')}`, label: ing.name },
        changes: [
          { field: 'quantity', before, after: before - faker.number.int({ min: 2, max: 18 }) },
          { field: 'unit', before: ing.unit, after: ing.unit },
          {
            field: 'reason',
            before: null,
            after: faker.helpers.arrayElement(['Daily usage', 'Wastage', 'Stock count']),
          },
        ].filter((c) => c.before !== c.after),
      }
    },
  },
  {
    module: 'purchasing',
    action: 'created',
    weight: 3,
    requires: 'purchasing.create',
    build: () => {
      const po = `PO-2025-${faker.string.numeric(4)}`
      return {
        record: { id: po.toLowerCase(), label: po },
        changes: [
          { field: 'supplier', before: null, after: faker.helpers.arrayElement(SUPPLIERS) },
          { field: 'lines', before: null, after: faker.number.int({ min: 2, max: 14 }) },
          { field: 'total', before: null, after: money(450, 8900) },
          { field: 'status', before: null, after: 'pending' },
        ],
      }
    },
  },
  {
    module: 'purchasing',
    action: 'approved',
    weight: 3,
    requires: 'purchasing.approve',
    build: () => {
      const po = `PO-2025-${faker.string.numeric(4)}`
      return {
        record: { id: po.toLowerCase(), label: po },
        changes: [{ field: 'status', before: 'pending', after: 'approved' }],
      }
    },
  },
  {
    module: 'expenses',
    action: 'created',
    weight: 3,
    requires: 'expenses.create',
    build: () => {
      const exp = `EXP-2025-${faker.string.numeric(4)}`
      return {
        record: { id: exp.toLowerCase(), label: exp },
        changes: [
          {
            field: 'category',
            before: null,
            after: faker.helpers.arrayElement(EXPENSE_CATEGORIES),
          },
          { field: 'amount', before: null, after: money(80, 4200) },
          { field: 'vatAmount', before: null, after: money(4, 210) },
        ],
      }
    },
  },
  {
    module: 'expenses',
    action: 'approved',
    weight: 3,
    requires: 'expenses.approve',
    build: () => {
      const exp = `EXP-2025-${faker.string.numeric(4)}`
      return {
        record: { id: exp.toLowerCase(), label: exp },
        changes: [{ field: 'status', before: 'pending', after: 'approved' }],
      }
    },
  },
  {
    module: 'reservations',
    action: 'created',
    weight: 4,
    requires: 'reservations.create',
    build: () => {
      const rsv = `RSV-${faker.string.numeric(5)}`
      return {
        record: { id: rsv.toLowerCase(), label: rsv },
        changes: [
          {
            field: 'guestName',
            before: null,
            after: `${faker.helpers.arrayElement(FIRST_NAMES)} ${faker.helpers.arrayElement(LAST_NAMES)}`,
          },
          { field: 'guests', before: null, after: faker.number.int({ min: 2, max: 12 }) },
          {
            field: 'time',
            before: null,
            after: faker.helpers.arrayElement(['19:00', '19:30', '20:00', '20:30', '21:00']),
          },
        ],
      }
    },
  },
  {
    module: 'customers',
    action: 'created',
    weight: 3,
    requires: 'customers.create',
    build: () => {
      const name = `${faker.helpers.arrayElement(FIRST_NAMES)} ${faker.helpers.arrayElement(LAST_NAMES)}`
      return {
        record: {
          id: `cus_${faker.string.alphanumeric({ length: 6, casing: 'lower' })}`,
          label: name,
        },
        changes: [
          { field: 'name', before: null, after: name },
          { field: 'phone', before: null, after: `+97150${faker.string.numeric(7)}` },
        ],
      }
    },
  },
  {
    module: 'tables',
    action: 'updated',
    weight: 2,
    requires: 'tables.edit',
    build: () => {
      const from = faker.number.int({ min: 1, max: 16 })
      return {
        record: { id: `tbl_${from}`, label: `Table T${from}` },
        changes: [
          {
            field: 'table',
            before: `T${from}`,
            after: `T${from + faker.number.int({ min: 1, max: 12 })}`,
          },
        ],
      }
    },
  },
  {
    module: 'reports',
    action: 'exported',
    weight: 2,
    requires: 'reports.export',
    build: () => ({
      record: {
        id: 'rpt_daily_sales',
        label: faker.helpers.arrayElement([
          'Daily sales report',
          'VAT return (Q3)',
          'Item sales by category',
        ]),
      },
      changes: [],
    }),
  },
  {
    module: 'settings',
    action: 'updated',
    weight: 1,
    requires: 'settings.edit',
    build: () => ({
      record: { id: 'settings_profile', label: 'Restaurant profile' },
      changes: [{ field: 'serviceChargePercent', before: 0, after: 10 }],
    }),
  },
]

function createAuditLog(users: UserRecord[], roles: RoleRecord[], now: number): AuditLog[] {
  const roleById = new Map(roles.map((r) => [r.id, r]))
  const ipByUser = new Map<string, string>()
  const ipFor = (userId: string) => {
    let ip = ipByUser.get(userId)
    if (!ip) {
      const prefix = faker.helpers.arrayElement(['94.200', '5.195', '86.96', '2.50', '10.10'])
      ip = `${prefix}.${faker.number.int({ min: 1, max: 254 })}.${faker.number.int({ min: 2, max: 254 })}`
      ipByUser.set(userId, ip)
    }
    return ip
  }
  const actorsFor = (t: AuditTemplate) =>
    users.filter((u) => !t.requires || roleById.get(u.roleId)?.permissions.includes(t.requires))

  const entries: AuditLog[] = []
  const weighted = TEMPLATES.map((t) => ({ value: t, weight: t.weight }))

  for (let i = 0; i < 640; i++) {
    const template = faker.helpers.weightedArrayElement(weighted)
    const candidates = actorsFor(template)
    const actor = faker.helpers.arrayElement(candidates.length ? candidates : users)
    // business hours in Dubai (UTC+4): 06:00–20:00 UTC → 10:00–24:00 local
    const day = now - faker.number.int({ min: 0, max: 60 }) * DAY
    const date = new Date(day)
    date.setUTCHours(
      faker.number.int({ min: 6, max: 19 }),
      faker.number.int({ min: 0, max: 59 }),
      faker.number.int({ min: 0, max: 59 }),
    )
    if (date.getTime() > now) date.setTime(now - faker.number.int({ min: 1, max: 600 }) * 60_000)

    const { record, changes } = template.build()
    entries.push({
      id: `log_${faker.string.alphanumeric({ length: 10, casing: 'lower' })}`,
      createdAt: date.toISOString(),
      actor: { id: actor.id, name: actor.name, avatarUrl: actor.avatarUrl },
      action: template.action,
      module: template.module,
      record,
      ip: ipFor(actor.id),
      userAgent: faker.helpers.arrayElement(USER_AGENTS),
      branchId: faker.helpers.arrayElement(actor.branchIds) ?? null,
      changes,
    })
  }
  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/* ─── Notifications ─────────────────────────────────────────────────────── */

function createNotifications(now: number): AppNotification[] {
  const min = 60_000
  const list: Omit<AppNotification, 'id'>[] = [
    {
      kind: 'newOrder',
      params: { orderNo: '18342', table: 'T7' },
      createdAt: iso(now - 2 * min),
      read: false,
    },
    { kind: 'lowStock', params: { count: 4 }, createdAt: iso(now - 18 * min), read: false },
    {
      kind: 'reservation',
      params: { guests: 6, time: '20:30' },
      createdAt: iso(now - 47 * min),
      read: false,
    },
    {
      kind: 'refundRequest',
      params: { orderNo: '18297', amount: 126.5 },
      createdAt: iso(now - 95 * min),
      read: true,
    },
    { kind: 'shiftStart', params: { count: 12 }, createdAt: iso(now - 5 * 60 * min), read: true },
    {
      kind: 'systemUpdate',
      params: { version: '1.0' },
      createdAt: iso(now - 26 * 60 * min),
      read: true,
    },
  ]
  return list.map((n, i) => ({ ...n, id: `ntf_${i + 1}` }))
}
