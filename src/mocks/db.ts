import type { AuditLog } from '@/features/audit-log/schemas/audit.schema'
import type { MenuCategory, MenuItem, Offer } from '@/features/customer-menu/schemas/menu.schema'
import type { AppNotification } from '@/features/notifications/schemas/notification.schema'
import type { Order } from '@/features/orders/schemas/order.schema'
import type { Role } from '@/features/roles/schemas/role.schema'
import type { Branch, RestaurantProfile } from '@/features/settings/schemas/settings.schema'
import type { SystemConfig } from '@/features/settings/schemas/system-config.schema'
import type { User } from '@/features/users/schemas/user.schema'
import { storage } from '@/lib/storage'
import { MOCK_DB_KEY } from './config'
import type { BackOfficeDb } from './back-office/types'
import type { FinanceDb } from './finance/types'
import type { OpsDb } from './ops/types'
import type { PeopleDb } from './people/types'
import type { ShopDb } from './seed/storefront'

/** Bump to force every browser to re-seed its mock database. */
export const DB_VERSION = 17

export interface UserRecord extends User {
  password: string
  pin: string | null
}

export type RoleRecord = Omit<Role, 'usersCount'>

export interface MockDb {
  version: number
  users: UserRecord[]
  roles: RoleRecord[]
  branches: Branch[]
  audit: AuditLog[]
  profile: RestaurantProfile
  notifications: AppNotification[]
  /** Public storefront menu */
  menu: { categories: MenuCategory[]; items: MenuItem[]; offers: Offer[] }
  /** Storefront data: promos, zones, tables (with their QR tokens), customers… */
  shop: ShopDb
  /** Every order — POS, waiter, QR, web and aggregators — in the shared order model */
  orders: Order[]
  /** Operations: floor areas, drivers, shifts, the order-event stream, KDS bumps… */
  ops: OpsDb
  /** Back office: menu admin, recipes, inventory, purchasing, suppliers (Phase 4) */
  bo: BackOfficeDb
  /** People & guests: HR, payroll, CRM, reservations, loyalty, marketing, reviews (Phase 5) */
  people: PeopleDb
  /** Finance: sales history, expenses, accounting and VAT (Phase 5B) */
  fin: FinanceDb
  /** System settings: receipt layout, printers, channels, notifications, brand (Phase 5) */
  config?: SystemConfig
}

/**
 * In-memory database, persisted to localStorage so changes survive reloads.
 * Assigned by `initDb()` before the worker starts; handlers read it at request time.
 */
export let db: MockDb

/** Used by the seed to run read-model helpers against a database that is still being built. */
export function setDb(next: MockDb) {
  db = next
}

/**
 * Loads the saved database, or seeds a fresh one. The seed (with faker) is imported only
 * when needed, so returning visitors never download it.
 */
export async function initDb() {
  const saved = storage.get<MockDb | null>(MOCK_DB_KEY, null)
  if (saved && saved.version === DB_VERSION) {
    db = saved
    return
  }
  const { createSeed } = await import('./seed')
  db = createSeed(DB_VERSION)
  if (!storage.trySet(MOCK_DB_KEY, db)) warnStorageFull()
}

/**
 * Tabs of the same browser share the mock database (a POS tab and a KDS opened on a second
 * screen see the same orders): another tab's save replaces this tab's copy. Saves within the
 * same ~150 ms window can overwrite each other — fine for a demo, a real backend has no such gap.
 */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== `apex.${MOCK_DB_KEY}` || !event.newValue) return
    try {
      const next = JSON.parse(event.newValue) as MockDb
      if (next.version === DB_VERSION) db = next
    } catch {
      /* a partial write — the next save brings the full copy */
    }
  })
}

let timer: ReturnType<typeof setTimeout> | undefined
let warnedStorageFull = false

/**
 * The mock DB fills a good part of the ~5 MB localStorage quota. When a save fails, changes
 * stay in memory for this tab only: warn once (non-blocking) and point to Reset demo data.
 */
function warnStorageFull() {
  console.warn('[mock api] Demo data could not be saved: browser storage is full.')
  if (warnedStorageFull || typeof window === 'undefined') return
  warnedStorageFull = true
  // The seed save runs before React mounts the toaster, and sonner drops toasts sent before
  // that: wait until the app has rendered (polls for up to ~15 s), then give effects a moment.
  const show = (tries: number) => {
    if (!document.getElementById('root')?.childElementCount && tries > 0) {
      setTimeout(() => show(tries - 1), 250)
      return
    }
    setTimeout(toastNow, 500)
  }
  const toastNow = () => {
    void Promise.all([import('sonner'), import('@/lib/i18n')]).then(
      ([{ toast }, { default: i18n }]) =>
        toast.warning(i18n.t('settings.mock.storageFull'), {
          description: i18n.t('settings.mock.storageFullHint'),
          duration: 12_000,
        }),
    )
  }
  show(60)
}

export function persist() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (!storage.trySet(MOCK_DB_KEY, db)) warnStorageFull()
  }, 150)
}
