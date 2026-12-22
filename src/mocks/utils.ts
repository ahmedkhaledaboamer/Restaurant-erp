import { delay, HttpResponse } from 'msw'
import type {
  AuditAction,
  AuditChange,
  AuditLog,
  AuditModule,
  AuditValue,
} from '@/features/audit-log/schemas/audit.schema'
import type { SessionUser } from '@/features/auth/schemas/auth.schema'
import type { Permission } from '@/lib/modules'
import type { PageMeta, Paginated, SortSpec } from '@/services/api/types'
import { getMockConfig } from './config'
import { db, persist, type UserRecord } from './db'

/* ─── Latency & failure simulation ──────────────────────────────────────── */

type RequestKind = 'read' | 'write' | 'auth' | 'stream'

/** Waits 300–800ms and occasionally throws a 500 so loading/error states are real. */
export async function simulate(kind: RequestKind = 'read') {
  const { minLatency, maxLatency, errorRate } = getMockConfig()
  // The live event stream is light and never fails (a real socket would just reconnect)
  if (kind === 'stream') return void (await delay(60 + Math.round(Math.random() * 120)))
  await delay(Math.round(minLatency + Math.random() * Math.max(0, maxLatency - minLatency)))
  const rate = kind === 'auth' ? 0 : kind === 'write' ? errorRate / 2 : errorRate
  if (Math.random() < rate) {
    throw fail(500, 'SERVER_ERROR', 'Simulated server error (mock API)')
  }
}

export function fail(
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string>,
  details?: Record<string, unknown>,
) {
  return HttpResponse.json({ code, message, fieldErrors, details }, { status })
}

export const uid = (prefix: string) =>
  `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-3)}`

/* ─── Auth helpers ──────────────────────────────────────────────────────── */

export const tokenFor = (userId: string) => `mock.${userId}.${Date.now().toString(36)}`

export function currentUser(request: Request): UserRecord {
  const header = request.headers.get('Authorization') ?? ''
  const userId = header.match(/^Bearer mock\.([^.]+)\./)?.[1]
  const user = userId ? db.users.find((u) => u.id === userId) : undefined
  if (!user) throw fail(401, 'UNAUTHORIZED', 'Session expired. Please sign in again.')
  if (user.status !== 'active') throw fail(401, 'ACCOUNT_INACTIVE', 'This account is inactive.')
  return user
}

export function permissionsOf(user: UserRecord): Permission[] {
  return db.roles.find((r) => r.id === user.roleId)?.permissions ?? []
}

/** Throws 403 unless the caller has the permission (or any of them, when given a list). */
export function requirePermission(
  request: Request,
  permission: Permission | Permission[],
): UserRecord {
  const user = currentUser(request)
  const anyOf = Array.isArray(permission) ? permission : [permission]
  const granted = permissionsOf(user)
  if (!anyOf.some((p) => granted.includes(p))) {
    throw fail(403, 'FORBIDDEN', `Missing permission: ${anyOf.join(' | ')}`)
  }
  return user
}

export function toSessionUser(user: UserRecord): SessionUser {
  const role = db.roles.find((r) => r.id === user.roleId)
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    roleId: user.roleId,
    roleKey: role?.key ?? null,
    roleNameEn: role?.nameEn ?? '—',
    roleNameAr: role?.nameAr ?? '—',
    roleColor: role?.color ?? 'slate',
    branchIds: user.branchIds,
    language: user.language,
  }
}

export function publicUser(user: UserRecord) {
  const { password: _password, pin: _pin, ...rest } = user
  return rest
}

/* ─── Audit trail for mock mutations ───────────────────────────────────── */

const sessionIps = new Map<string, string>()
const ipFor = (userId: string) => {
  let ip = sessionIps.get(userId)
  if (!ip) {
    ip = `94.200.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 2}`
    sessionIps.set(userId, ip)
  }
  return ip
}

export function audit(
  actor: Pick<UserRecord, 'id' | 'name' | 'avatarUrl' | 'branchIds'>,
  action: AuditAction,
  module: AuditModule,
  record: AuditLog['record'],
  changes: AuditChange[] = [],
) {
  db.audit.unshift({
    id: uid('log'),
    createdAt: new Date().toISOString(),
    actor: { id: actor.id, name: actor.name, avatarUrl: actor.avatarUrl },
    action,
    module,
    record,
    ip: ipFor(actor.id),
    userAgent: navigator.userAgent,
    branchId: actor.branchIds[0] ?? null,
    changes,
  })
  persist()
}

/** Field-level diff for the audit log. */
export function diff<T extends object>(before: T, after: T, fields: (keyof T)[]): AuditChange[] {
  const changes: AuditChange[] = []
  for (const field of fields) {
    const a = before[field] as AuditValue
    const b = after[field] as AuditValue
    if (JSON.stringify(a) !== JSON.stringify(b))
      changes.push({ field: String(field), before: a, after: b })
  }
  return changes
}

/* ─── Server-side list processing (search, filter, sort, paginate) ─────── */

type Primitive = string | number | boolean | null | undefined

export type FilterSpec<T> =
  | { type: 'in'; get: (item: T) => Primitive | Primitive[] }
  | { type: 'dateRange'; get: (item: T) => string | null }
  | { type: 'numberRange'; get: (item: T) => number | null }

export interface ListConfig<T> {
  search?: (item: T) => (string | null | undefined)[]
  filters?: Record<string, FilterSpec<T>>
  sorters?: Record<string, (item: T) => string | number | null>
  defaultSort?: SortSpec[]
}

const DUBAI_OFFSET = '+04:00'

export function applyListQuery<T>(items: T[], url: URL, config: ListConfig<T>): Paginated<T> {
  const params = url.searchParams
  let result = items

  const q = params.get('q')?.trim().toLowerCase()
  if (q && config.search) {
    result = result.filter((item) => config.search!(item).some((v) => v?.toLowerCase().includes(q)))
  }

  for (const [key, spec] of Object.entries(config.filters ?? {})) {
    if (spec.type === 'in') {
      const raw = params.get(key)
      if (!raw) continue
      const wanted = raw.split(',')
      result = result.filter((item) => {
        const value = spec.get(item)
        const values = Array.isArray(value) ? value : [value]
        return values.some((v) => wanted.includes(String(v)))
      })
    } else if (spec.type === 'dateRange') {
      const from = params.get(`${key}From`)
      const to = params.get(`${key}To`)
      if (!from && !to) continue
      const fromMs = from ? new Date(`${from}T00:00:00${DUBAI_OFFSET}`).getTime() : -Infinity
      const toMs = to ? new Date(`${to}T23:59:59.999${DUBAI_OFFSET}`).getTime() : Infinity
      result = result.filter((item) => {
        const v = spec.get(item)
        if (!v) return false
        const t = new Date(v).getTime()
        return t >= fromMs && t <= toMs
      })
    } else {
      const min = params.get(`${key}Min`)
      const max = params.get(`${key}Max`)
      if (min == null && max == null) continue
      result = result.filter((item) => {
        const v = spec.get(item)
        if (v == null) return false
        return (min == null || v >= Number(min)) && (max == null || v <= Number(max))
      })
    }
  }

  const sort: SortSpec[] = params.get('sort')
    ? params
        .get('sort')!
        .split(',')
        .map((s) => {
          const [id, dir] = s.split(':')
          return { id: id ?? '', desc: dir === 'desc' }
        })
    : (config.defaultSort ?? [])

  const sorters = sort.filter((s) => config.sorters?.[s.id])
  if (sorters.length) {
    result = [...result].sort((a, b) => {
      for (const s of sorters) {
        const get = config.sorters![s.id]!
        const va = get(a)
        const vb = get(b)
        if (va === vb) continue
        if (va == null) return 1
        if (vb == null) return -1
        const cmp =
          typeof va === 'number' && typeof vb === 'number'
            ? va - vb
            : String(va).localeCompare(String(vb), undefined, { sensitivity: 'base' })
        if (cmp !== 0) return s.desc ? -cmp : cmp
      }
      return 0
    })
  }

  const pageSize = Math.min(Math.max(Number(params.get('pageSize')) || 20, 1), 10_000)
  const total = result.length
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(Number(params.get('page')) || 1, 1), pageCount)
  const meta: PageMeta = { total, page, pageSize, pageCount }

  return { data: result.slice((page - 1) * pageSize, page * pageSize), meta }
}

/** Small deterministic PRNG for stable dashboard numbers. */
export function seededRandom(seedText: string) {
  let seed = 0
  for (let i = 0; i < seedText.length; i++) seed = (seed * 31 + seedText.charCodeAt(i)) | 0
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
