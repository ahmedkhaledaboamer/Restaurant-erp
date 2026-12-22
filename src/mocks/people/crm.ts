/**
 * CRM read models for the mock API.
 * ~1,500 customers = the storefront's real accounts (Phase 2) + generated history customers.
 * History customers are derived from a fixed seed, so only staff edits are stored.
 */
import type { LoyaltyTier } from '@/features/customer-account/schemas/customer.schema'
import type { CrmCustomer, CustomerTag } from '@/features/customers/schemas/crm.schema'
import type { AdminPromo, PromoStatus, PromoUsage } from '@/features/loyalty/schemas/loyalty.schema'
import { round2 } from '@/features/payroll/lib/payroll'
import type { Review } from '@/features/reviews/schemas/review.schema'
import { dayKey, DAY_MS } from '@/features/scheduling/lib/dates'
import { db } from '../db'
import { FIRST_NAMES, LAST_NAMES } from '../seed/fixtures'
import { seededRandom } from '../utils'

/* ─── Loyalty rules ─────────────────────────────────────────────────────── */

export function tierFor(lifetimePoints: number): LoyaltyTier {
  const tiers = [...db.people.loyalty.tiers].sort((a, b) => b.threshold - a.threshold)
  return tiers.find((t) => lifetimePoints >= t.threshold)?.key ?? 'silver'
}

/** Points a customer earns for an order total (program off → 0). */
export function pointsFor(total: number, tier: LoyaltyTier) {
  const program = db.people.loyalty
  if (!program.enabled) return 0
  const multiplier = program.tiers.find((t) => t.key === tier)?.multiplier ?? 1
  return Math.floor(total * program.pointsPerAed * multiplier)
}

/* ─── Customers ─────────────────────────────────────────────────────────── */

const pad = (n: number) => String(n).padStart(4, '0')
export const generatedId = (i: number) => `crm_${pad(i + 1)}`

interface GeneratedCache {
  key: string
  list: CrmCustomer[]
}
let cache: GeneratedCache | null = null

/** History customers (deterministic). */
function generatedCustomers(): CrmCustomer[] {
  const { seededAt, crm } = db.people
  const key = `${seededAt}:${crm.generatedCount}`
  if (cache?.key === key) return cache.list
  const rng = seededRandom(`crm:${seededAt}`)
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)]!
  const list: CrmCustomer[] = []
  for (let i = 0; i < crm.generatedCount; i++) {
    const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`
    const createdAt = seededAt - Math.floor(rng() * 720) * DAY_MS - Math.floor(rng() * DAY_MS)
    // Most customers come a few times; a few are regulars
    const r = rng()
    const visits =
      r < 0.45
        ? 1 + Math.floor(rng() * 2)
        : r < 0.85
          ? 3 + Math.floor(rng() * 8)
          : 11 + Math.floor(rng() * 30)
    const avg = 45 + Math.floor(rng() * 190)
    const totalSpent = round2(visits * avg * (0.85 + rng() * 0.3))
    const since = Math.max(0, seededAt - createdAt)
    const recency = Math.pow(rng(), visits > 6 ? 2.2 : 1.1)
    const lastVisitAt = new Date(seededAt - Math.floor(recency * since)).toISOString()
    const lifetime = Math.floor(totalSpent)
    const redeemed = Math.floor(lifetime * rng() * 0.4)
    const month = 1 + Math.floor(rng() * 12)
    const day = 1 + Math.floor(rng() * 28)
    const local = String(Math.floor(rng() * 10_000_000)).padStart(7, '0')
    list.push({
      id: generatedId(i),
      name,
      phone: `+97156${local}`,
      email:
        rng() < 0.6 ? `${name.toLowerCase().replace(/[^a-z]+/g, '.')}${i % 97}@example.com` : null,
      language: rng() < 0.35 ? 'ar' : 'en',
      createdAt: new Date(createdAt).toISOString(),
      birthday:
        rng() < 0.7 ? `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : null,
      visits,
      totalSpent,
      averageTicket: round2(totalSpent / visits),
      lastVisitAt,
      tier: 'silver',
      points: lifetime - redeemed,
      tags: [],
      manualTags: rng() < 0.02 ? ['vip'] : [],
      notes: rng() < 0.04 ? pick(NOTES) : '',
      hasAccount: rng() < 0.3,
      marketingOptIn: rng() < 0.8,
      // lifetime points are kept to compute the tier below
      ...({ lifetime } as object),
    } as CrmCustomer)
  }
  cache = { key, list }
  return list
}

const NOTES = [
  'Allergic to nuts — always confirm with the kitchen.',
  'Prefers a window table on the terrace.',
  'Lactose intolerant.',
  'Regular Friday lunch with family (6 people).',
  'Vegetarian — no fish sauce.',
]

/** Visit stats for a storefront account, from its real orders. */
function orderStats(customerId: string, phone: string) {
  let visits = 0
  let spent = 0
  let last: string | null = null
  for (const o of db.orders) {
    if (o.status === 'cancelled') continue
    if (o.customer?.id !== customerId && o.customer?.phone !== phone) continue
    visits++
    spent += o.totals.total
    if (!last || o.createdAt > last) last = o.createdAt
  }
  return { visits, spent: round2(spent), last }
}

function computedTags(c: CrmCustomer, now: number): CustomerTag[] {
  const tags = new Set<CustomerTag>(c.manualTags)
  if (c.totalSpent >= 5000) tags.add('vip')
  if (Date.parse(c.createdAt) > now - 30 * DAY_MS) tags.add('new')
  if (c.visits >= 6) tags.add('regular')
  if (c.visits >= 3 && c.lastVisitAt && Date.parse(c.lastVisitAt) < now - 45 * DAY_MS)
    tags.add('atRisk')
  return [...tags]
}

/** Every customer the CRM shows, with staff edits applied. */
export function allCustomers(now = Date.now()): CrmCustomer[] {
  const { overrides, created } = db.people.crm
  const realPhones = new Set(db.shop.customers.map((c) => c.phone))
  const real: CrmCustomer[] = db.shop.customers.map((c) => {
    const stats = orderStats(c.id, c.phone)
    return {
      id: c.id,
      name: c.name || c.phone,
      phone: c.phone,
      email: c.email || null,
      language: c.language,
      createdAt: c.createdAt,
      birthday: null,
      visits: stats.visits,
      totalSpent: stats.spent,
      averageTicket: stats.visits ? round2(stats.spent / stats.visits) : 0,
      lastVisitAt: stats.last,
      tier: c.tier,
      points: c.points,
      tags: [],
      manualTags: [],
      notes: '',
      hasAccount: true,
      marketingOptIn: true,
    }
  })
  const generated = generatedCustomers().filter((c) => !realPhones.has(c.phone))
  return [...real, ...created, ...generated]
    .map((base) => {
      const o = overrides[base.id]
      const lifetime = (base as CrmCustomer & { lifetime?: number }).lifetime
      const merged: CrmCustomer = {
        ...base,
        ...(o ?? {}),
        points: Math.max(0, base.points + (o?.pointsAdjustment ?? 0)),
      } as CrmCustomer
      delete (
        merged as Partial<
          CrmCustomer & { deleted: boolean; pointsAdjustment: number; lifetime: number }
        >
      ).deleted
      delete (merged as Partial<CrmCustomer & { pointsAdjustment: number }>).pointsAdjustment
      delete (merged as Partial<CrmCustomer & { lifetime: number }>).lifetime
      if (!base.hasAccount || lifetime != null)
        merged.tier = tierFor(lifetime ?? Math.floor(base.totalSpent))
      merged.tags = computedTags(merged, now)
      return { merged, deleted: o?.deleted === true }
    })
    .filter((x) => !x.deleted)
    .map((x) => x.merged)
}

export const customerById = (id: string) => allCustomers().find((c) => c.id === id)

/* ─── Promos ────────────────────────────────────────────────────────────── */

export function promoUsage(code: string): PromoUsage {
  let uses = 0
  let discount = 0
  let revenue = 0
  let last: string | null = null
  const customers = new Set<string>()
  for (const o of db.orders) {
    if (o.promoCode !== code || o.status === 'cancelled') continue
    uses++
    discount += o.promoDiscount
    revenue += o.totals.total
    if (o.customer?.id) customers.add(o.customer.id)
    if (!last || o.createdAt > last) last = o.createdAt
  }
  return {
    uses,
    discountGiven: round2(discount),
    revenue: round2(revenue),
    customers: customers.size,
    lastUsedAt: last,
  }
}

export function adminPromos(now = Date.now()): AdminPromo[] {
  return db.shop.promos.map((p) => {
    const rules = db.people.promoRules[p.code] ?? {
      active: true,
      startsAt: null,
      maxUses: null,
      perCustomerLimit: null,
      channels: ['web', 'app', 'pos'],
      createdAt: new Date(db.people.seededAt).toISOString(),
    }
    const usage = promoUsage(p.code)
    let status: PromoStatus = 'active'
    if (!rules.active) status = 'paused'
    else if (p.expiresAt && Date.parse(p.expiresAt) < now) status = 'expired'
    else if (rules.startsAt && Date.parse(rules.startsAt) > now) status = 'scheduled'
    else if (rules.maxUses != null && usage.uses >= rules.maxUses) status = 'exhausted'
    return { ...p, ...rules, usage, status }
  })
}

/** Extra admin rules the storefront checks (pause, start date, usage limits). */
export function promoRuleError(code: string, customerId: string | null, now = Date.now()) {
  const rules = db.people.promoRules[code]
  if (!rules) return null
  if (!rules.active || (rules.startsAt && Date.parse(rules.startsAt) > now)) return 'PROMO_INACTIVE'
  if (rules.maxUses != null && promoUsage(code).uses >= rules.maxUses) return 'PROMO_USAGE_LIMIT'
  if (customerId && rules.perCustomerLimit != null) {
    const used = db.orders.filter(
      (o) => o.promoCode === code && o.customer?.id === customerId && o.status !== 'cancelled',
    ).length
    if (used >= rules.perCustomerLimit) return 'PROMO_CUSTOMER_LIMIT'
  }
  return null
}

/* ─── Reviews ───────────────────────────────────────────────────────────── */

/** Storefront ratings (on orders) + reviews from other channels, with replies applied. */
export function allReviews(): Review[] {
  const fromOrders: Review[] = db.orders
    .filter((o) => o.rating)
    .map((o) => {
      const r = o.rating!
      const id = `rev_${o.id}`
      const state = db.people.reviewState[id]
      return {
        id,
        source: 'storefront',
        orderId: o.id,
        orderNumber: o.number,
        customerId: o.customer?.id ?? null,
        customerName: o.customer?.name || '—',
        branchId: o.branchId,
        rating: Math.round((r.food + r.service) / 2),
        food: r.food,
        service: r.service,
        comment: r.comment,
        createdAt: r.createdAt,
        reply: state?.reply ?? null,
        resolved: state?.resolved ?? false,
        resolvedAt: state?.resolvedAt ?? null,
      }
    })
  return [...fromOrders, ...db.people.reviews].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )
}

export const todayKey = () => dayKey(Date.now())
