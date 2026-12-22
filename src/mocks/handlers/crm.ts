import { http, HttpResponse } from 'msw'
import type { Customer } from '@/features/customer-account/schemas/customer.schema'
import type { Promo } from '@/features/customer-menu/schemas/menu.schema'
import type {
  CrmCustomer,
  CustomerOrderSummary,
  CustomerPayload,
  CustomerProfile,
  CustomerStats,
  Segment,
} from '@/features/customers/schemas/crm.schema'
import type {
  LoyaltySettings,
  PromoPayload,
  PromoRules,
} from '@/features/loyalty/schemas/loyalty.schema'
import type { Campaign, CampaignPayload } from '@/features/marketing/schemas/campaign.schema'
import { round2 } from '@/features/payroll/lib/payroll'
import type {
  MessageChannel,
  MessageTemplate,
  Reservation,
  ReservationPayload,
  ReservationStatus,
  ReservationTimeline,
  WaitlistEntry,
  WaitlistPayload,
} from '@/features/reservations/schemas/reservation.schema'
import type { Review, ReviewSummary } from '@/features/reviews/schemas/review.schema'
import { addDays, dayKey, DAY_MS, weekStartOf } from '@/features/scheduling/lib/dates'
import { db, persist } from '../db'
import { adminPromos, allCustomers, allReviews, promoUsage, tierFor } from '../people/crm'
import {
  branchTables,
  CLOSE_TIME,
  conflicts,
  OPEN_TIME,
  startMs,
  suggestTables,
} from '../people/reservations'
import { addPoints } from '../shop'
import {
  applyListQuery,
  audit,
  diff,
  fail,
  requirePermission,
  seededRandom,
  simulate,
  uid,
} from '../utils'

const api = (path: string) => `*/api${path}`
const MIN = 60_000

/* ─── Customers ─────────────────────────────────────────────────────────── */

/** Filters that need more than the generic list query (used by segments and campaigns). */
function customFilter(list: CrmCustomer[], params: URLSearchParams, now = Date.now()) {
  let out = list
  const inactive = Number(params.get('inactiveDays'))
  if (inactive > 0) {
    const cutoff = now - inactive * DAY_MS
    out = out.filter((c) => !c.lastVisitAt || Date.parse(c.lastVisitAt) < cutoff)
  }
  const bm = params.get('birthdayMonth')
  if (bm) {
    const month = bm === 'current' ? dayKey(now).slice(5, 7) : bm.padStart(2, '0')
    out = out.filter((c) => c.birthday?.startsWith(month))
  }
  return out
}

const LIST_CONFIG = {
  search: (c: CrmCustomer) => [c.name, c.phone, c.email],
  filters: {
    tier: { type: 'in' as const, get: (c: CrmCustomer) => c.tier },
    tags: { type: 'in' as const, get: (c: CrmCustomer) => c.tags },
    language: { type: 'in' as const, get: (c: CrmCustomer) => c.language },
    optIn: { type: 'in' as const, get: (c: CrmCustomer) => (c.marketingOptIn ? 'yes' : 'no') },
    account: { type: 'in' as const, get: (c: CrmCustomer) => (c.hasAccount ? 'yes' : 'no') },
    spent: { type: 'numberRange' as const, get: (c: CrmCustomer) => c.totalSpent },
    visits: { type: 'numberRange' as const, get: (c: CrmCustomer) => c.visits },
    points: { type: 'numberRange' as const, get: (c: CrmCustomer) => c.points },
    lastVisit: { type: 'dateRange' as const, get: (c: CrmCustomer) => c.lastVisitAt },
    createdAt: { type: 'dateRange' as const, get: (c: CrmCustomer) => c.createdAt },
  },
  sorters: {
    name: (c: CrmCustomer) => c.name,
    visits: (c: CrmCustomer) => c.visits,
    totalSpent: (c: CrmCustomer) => c.totalSpent,
    averageTicket: (c: CrmCustomer) => c.averageTicket,
    lastVisitAt: (c: CrmCustomer) => c.lastVisitAt,
    points: (c: CrmCustomer) => c.points,
    createdAt: (c: CrmCustomer) => c.createdAt,
  },
}

/** Customers matching URL-style filters (segments, campaign audiences). */
export function audienceOf(filters: Record<string, string>, optInOnly = false) {
  const params = new URLSearchParams(filters)
  params.set('pageSize', '10000')
  params.delete('page')
  const url = new URL(`http://x/?${params.toString()}`)
  const list = customFilter(allCustomers(), params)
  const result = applyListQuery(list, url, LIST_CONFIG).data
  return optInOnly ? result.filter((c) => c.marketingOptIn) : result
}

function findCustomer(id: string) {
  const c = allCustomers().find((x) => x.id === id)
  if (!c) throw fail(404, 'NOT_FOUND', 'Customer not found.')
  return c
}

const realCustomer = (id: string): Customer | undefined =>
  db.shop.customers.find((c) => c.id === id)

/** Plausible visit history for customers that pre-date the system (deterministic). */
function historicalOrders(c: CrmCustomer): CustomerOrderSummary[] {
  const rng = seededRandom(`hist:${c.id}`)
  const from = Date.parse(c.createdAt)
  const to = c.lastVisitAt ? Date.parse(c.lastVisitAt) : from
  const count = Math.min(c.visits, 20)
  const list: CustomerOrderSummary[] = []
  for (let i = 0; i < count; i++) {
    const at = i === 0 ? to : from + rng() * Math.max(0, to - from)
    const type = rng() < 0.5 ? 'dine_in' : rng() < 0.6 ? 'delivery' : 'takeaway'
    list.push({
      id: `${c.id}_h${i}`,
      number: `H-${Math.floor(10000 + rng() * 89999)}`,
      createdAt: new Date(at).toISOString(),
      type,
      source: type === 'dine_in' ? 'pos' : rng() < 0.5 ? 'web' : 'talabat',
      total: round2(c.averageTicket * (0.7 + rng() * 0.6)),
      status: 'completed',
      items: 1 + Math.floor(rng() * 6),
      promoCode: null,
      rating: null,
    })
  }
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

function profileOf(c: CrmCustomer): CustomerProfile {
  const orders = db.orders
    .filter((o) => o.customer?.id === c.id || (o.customer?.phone && o.customer.phone === c.phone))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const summaries: CustomerOrderSummary[] = orders.map((o) => ({
    id: o.id,
    number: o.number,
    createdAt: o.createdAt,
    type: o.type,
    source: o.source,
    total: o.totals.total,
    status: o.status,
    items: o.items.filter((i) => i.kitchenStatus !== 'voided').reduce((s, i) => s + i.quantity, 0),
    promoCode: o.promoCode,
    rating: o.rating ? Math.round((o.rating.food + o.rating.service) / 2) : null,
  }))
  const favourites = new Map<
    string,
    { itemId: string; nameEn: string; nameAr: string; count: number }
  >()
  for (const o of orders)
    for (const i of o.items) {
      if (i.kitchenStatus === 'voided') continue
      const f = favourites.get(i.itemId) ?? {
        itemId: i.itemId,
        nameEn: i.nameEn,
        nameAr: i.nameAr,
        count: 0,
      }
      f.count += i.quantity
      favourites.set(i.itemId, f)
    }
  if (!favourites.size && db.menu.items.length) {
    const rng = seededRandom(`fav:${c.id}`)
    for (let k = 0; k < 3; k++) {
      const item = db.menu.items[Math.floor(rng() * db.menu.items.length)]!
      favourites.set(item.id, {
        itemId: item.id,
        nameEn: item.nameEn,
        nameAr: item.nameAr,
        count: Math.max(1, Math.round(c.visits * (0.6 - k * 0.15))),
      })
    }
  }
  const coupons = new Map<string, { code: string; uses: number; lastUsedAt: string }>()
  for (const o of orders) {
    if (!o.promoCode) continue
    const x = coupons.get(o.promoCode) ?? { code: o.promoCode, uses: 0, lastUsedAt: o.createdAt }
    x.uses++
    if (o.createdAt > x.lastUsedAt) x.lastUsedAt = o.createdAt
    coupons.set(o.promoCode, x)
  }
  const history = db.shop.loyalty[c.id] ?? []
  const points = history.map((h) => ({
    id: h.id,
    type: h.type,
    points: h.points,
    descriptionEn: h.descriptionEn,
    descriptionAr: h.descriptionAr,
    createdAt: h.createdAt,
  }))
  if (!realCustomer(c.id) && c.visits) {
    points.push({
      id: `${c.id}_earned`,
      type: 'earned',
      points: Math.floor(c.totalSpent),
      descriptionEn: `Points from ${c.visits} earlier visits`,
      descriptionAr: `نقاط من ${c.visits} زيارات سابقة`,
      createdAt: c.lastVisitAt ?? c.createdAt,
    })
  }
  return {
    customer: c,
    addresses: (db.shop.addresses[c.id] ?? []).map((a) => ({
      id: a.id,
      label: a.label,
      line: [a.apartment, a.building, a.street].filter(Boolean).join(', '),
      isDefault: a.isDefault,
    })),
    orders: summaries.length ? summaries.slice(0, 50) : historicalOrders(c),
    favourites: [...favourites.values()].sort((a, b) => b.count - a.count).slice(0, 5),
    points: points.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    reviews: allReviews()
      .filter((r) => r.customerId === c.id)
      .map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt })),
    coupons: [...coupons.values()],
    reservations: db.people.reservations
      .filter((r) => r.customerId === c.id || r.phone === c.phone)
      .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`))
      .map((r) => ({
        id: r.id,
        code: r.code,
        date: r.date,
        time: r.time,
        partySize: r.partySize,
        status: r.status,
      })),
  }
}

function customerStats(now = Date.now()): CustomerStats {
  const list = allCustomers(now)
  const monthStart = `${dayKey(now).slice(0, 7)}-01`
  const spenders = list.filter((c) => c.visits > 0)
  const points = list.reduce((s, c) => s + c.points, 0)
  return {
    total: list.length,
    newThisMonth: list.filter((c) => dayKey(Date.parse(c.createdAt)) >= monthStart).length,
    returning: list.filter((c) => c.visits >= 2).length,
    vip: list.filter((c) => c.tags.includes('vip')).length,
    atRisk: list.filter((c) => c.tags.includes('atRisk')).length,
    pointsLiability: round2(points / (db.people.loyalty.pointsPerAedRedeemed || 10)),
    averageSpend: spenders.length
      ? round2(spenders.reduce((s, c) => s + c.totalSpent, 0) / spenders.length)
      : 0,
  }
}

/* ─── Reservations ──────────────────────────────────────────────────────── */

function findReservation(id: string) {
  const r = db.people.reservations.find((x) => x.id === id)
  if (!r) throw fail(404, 'NOT_FOUND', 'Reservation not found.')
  return r
}

function assertTablesFree(
  tableIds: string[],
  r: Pick<Reservation, 'date' | 'time' | 'durationMinutes'>,
  exceptId?: string,
) {
  if (!tableIds.length) return
  const from = startMs(r)
  const clash = conflicts(tableIds, from, from + r.durationMinutes * MIN, exceptId)
  if (clash.length)
    throw fail(
      409,
      'TABLE_CONFLICT',
      'The table is already booked at that time.',
      { tableIds: 'crm.errors.tableConflict' },
      { reservations: clash.map((c) => c.code) },
    )
}

const tableNumbers = (ids: string[]) =>
  ids.map((id) => db.shop.tables.find((t) => t.id === id)?.number ?? 0)

/* ─── Campaigns ─────────────────────────────────────────────────────────── */

function simulateSend(c: Campaign, now = Date.now()) {
  const audience = audienceOf(c.filters, true).length
  const rng = seededRandom(`cmp:${c.id}`)
  const sent = audience
  const delivered = Math.round(sent * (0.94 + rng() * 0.05))
  const openRate = c.channel === 'whatsapp' ? 0.75 : c.channel === 'email' ? 0.3 : 0.45
  const opened = Math.round(delivered * (openRate + rng() * 0.08))
  c.status = 'sent'
  c.sentAt = new Date(now).toISOString()
  c.stats = {
    audience,
    sent,
    delivered,
    opened,
    clicked: Math.round(opened * (0.15 + rng() * 0.12)),
    failed: sent - delivered,
  }
}

/** Scheduled campaigns go out when their time comes (checked on read). */
function releaseScheduled(now = Date.now()) {
  let changed = false
  for (const c of db.people.campaigns) {
    if (c.status === 'scheduled' && c.scheduledFor && Date.parse(c.scheduledFor) <= now) {
      simulateSend(c, Date.parse(c.scheduledFor))
      changed = true
    }
  }
  if (changed) persist()
}

/* ─── Reviews ───────────────────────────────────────────────────────────── */

function setReviewState(
  id: string,
  patch: Partial<Pick<Review, 'reply' | 'resolved' | 'resolvedAt'>>,
) {
  const external = db.people.reviews.find((r) => r.id === id)
  if (external) return Object.assign(external, patch)
  const review = allReviews().find((r) => r.id === id)
  if (!review) throw fail(404, 'NOT_FOUND', 'Review not found.')
  const state = db.people.reviewState[id] ?? {
    reply: review.reply,
    resolved: review.resolved,
    resolvedAt: review.resolvedAt,
  }
  db.people.reviewState[id] = { ...state, ...patch }
  return { ...review, ...db.people.reviewState[id] }
}

function reviewSummary(list: Review[]): ReviewSummary {
  const distribution: ReviewSummary['distribution'] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  const weeks = new Map<string, { sum: number; count: number }>()
  for (const r of list) {
    distribution[Math.min(5, Math.max(1, r.rating)) as 1 | 2 | 3 | 4 | 5]++
    const week = weekStartOf(dayKey(Date.parse(r.createdAt)))
    const w = weeks.get(week) ?? { sum: 0, count: 0 }
    w.sum += r.rating
    w.count++
    weeks.set(week, w)
  }
  return {
    average: list.length ? round2(list.reduce((s, r) => s + r.rating, 0) / list.length) : 0,
    count: list.length,
    withComment: list.filter((r) => r.comment.trim()).length,
    unresolved: list.filter((r) => r.rating <= 3 && !r.resolved).length,
    distribution,
    trend: [...weeks.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, w]) => ({ week, average: round2(w.sum / w.count), count: w.count })),
  }
}

function reviewsIn(url: URL) {
  const from = url.searchParams.get('from')
  const to = url.searchParams.get('to')
  const branchId = url.searchParams.get('branchId')
  return allReviews().filter((r) => {
    const d = dayKey(Date.parse(r.createdAt))
    return (!from || d >= from) && (!to || d <= to) && (!branchId || r.branchId === branchId)
  })
}

export const crmHandlers = [
  /* Customers */
  http.get(api('/crm/customers'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['customers.view', 'loyalty.view'])
    const url = new URL(request.url)
    const list = customFilter(allCustomers(), url.searchParams)
    return HttpResponse.json(
      applyListQuery(list, url, {
        ...LIST_CONFIG,
        defaultSort: [{ id: 'lastVisitAt', desc: true }],
      }),
    )
  }),

  http.get(api('/crm/customers/stats'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['customers.view', 'dashboard.view', 'reports.view'])
    return HttpResponse.json(customerStats())
  }),

  http.get(api('/crm/customers/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'customers.view')
    return HttpResponse.json(profileOf(findCustomer(String(params.id))))
  }),

  http.post(api('/crm/customers'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'customers.create')
    const body = (await request.json()) as CustomerPayload
    const phone = `+971${body.phone}`
    if (allCustomers().some((c) => c.phone === phone))
      return fail(409, 'PHONE_TAKEN', 'A customer with this phone already exists.', {
        phone: 'crm.errors.phoneTaken',
      })
    const customer: CrmCustomer = {
      id: uid('crm'),
      name: body.name,
      phone,
      email: body.email || null,
      language: body.language,
      createdAt: new Date().toISOString(),
      birthday: body.birthday || null,
      visits: 0,
      totalSpent: 0,
      averageTicket: 0,
      lastVisitAt: null,
      tier: 'silver',
      points: 0,
      tags: [],
      manualTags: body.manualTags,
      notes: body.notes,
      hasAccount: false,
      marketingOptIn: body.marketingOptIn,
    }
    db.people.crm.created.unshift(customer)
    audit(actor, 'created', 'customers', { id: customer.id, label: customer.name })
    persist()
    return HttpResponse.json(findCustomer(customer.id), { status: 201 })
  }),

  http.patch(api('/crm/customers/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'customers.edit')
    const id = String(params.id)
    const before = findCustomer(id)
    const body = (await request.json()) as CustomerPayload
    const phone = `+971${body.phone}`
    if (allCustomers().some((c) => c.phone === phone && c.id !== id))
      return fail(409, 'PHONE_TAKEN', 'A customer with this phone already exists.', {
        phone: 'crm.errors.phoneTaken',
      })
    const patch = {
      name: body.name,
      phone,
      email: body.email || null,
      language: body.language,
      birthday: body.birthday || null,
      notes: body.notes,
      manualTags: body.manualTags,
      marketingOptIn: body.marketingOptIn,
    }
    const created = db.people.crm.created.find((c) => c.id === id)
    if (created) Object.assign(created, patch)
    else {
      db.people.crm.overrides[id] = { ...db.people.crm.overrides[id], ...patch }
      const real = realCustomer(id)
      // Storefront accounts keep their profile in sync (name, e-mail, language)
      if (real)
        Object.assign(real, {
          name: patch.name,
          email: patch.email ?? '',
          language: patch.language,
        })
    }
    const after = findCustomer(id)
    audit(
      actor,
      'updated',
      'customers',
      { id, label: after.name },
      diff(before, after, [
        'name',
        'phone',
        'email',
        'language',
        'birthday',
        'notes',
        'manualTags',
        'marketingOptIn',
      ]),
    )
    persist()
    return HttpResponse.json(after)
  }),

  http.delete(api('/crm/customers/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'customers.delete')
    const c = findCustomer(String(params.id))
    if (realCustomer(c.id))
      return fail(
        409,
        'CUSTOMER_HAS_ACCOUNT',
        'Customers with an app account cannot be deleted here.',
      )
    const created = db.people.crm.created.findIndex((x) => x.id === c.id)
    if (created >= 0) db.people.crm.created.splice(created, 1)
    else db.people.crm.overrides[c.id] = { ...db.people.crm.overrides[c.id], deleted: true }
    audit(actor, 'deleted', 'customers', { id: c.id, label: c.name })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(api('/crm/customers/:id/points'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'loyalty.adjustPoints')
    const c = findCustomer(String(params.id))
    const body = (await request.json()) as { points: number; reason: string }
    const points = Math.trunc(Number(body.points))
    if (!points || !body.reason?.trim())
      return fail(422, 'VALIDATION', 'Points and a reason are required.', {
        points: 'validation.required',
      })
    if (c.points + points < 0)
      return fail(422, 'POINTS_NEGATIVE', 'The balance cannot go below zero.', {
        points: 'crm.errors.pointsNegative',
      })
    const real = realCustomer(c.id)
    if (real) addPoints(real, points)
    else {
      const o = db.people.crm.overrides[c.id] ?? {}
      db.people.crm.overrides[c.id] = { ...o, pointsAdjustment: (o.pointsAdjustment ?? 0) + points }
      const created = db.people.crm.created.find((x) => x.id === c.id)
      if (created) {
        created.points = Math.max(0, created.points + points)
        db.people.crm.overrides[c.id]!.pointsAdjustment = 0
      }
    }
    ;(db.shop.loyalty[c.id] ??= []).unshift({
      id: uid('ltx'),
      type: points > 0 ? 'bonus' : 'redeemed',
      points,
      orderNumber: null,
      descriptionEn: `Manual adjustment: ${body.reason.trim()}`,
      descriptionAr: `تعديل يدوي: ${body.reason.trim()}`,
      createdAt: new Date().toISOString(),
    })
    audit(actor, 'adjusted', 'loyalty', { id: c.id, label: c.name }, [
      { field: 'points', before: c.points, after: c.points + points },
      { field: 'reason', before: null, after: body.reason.trim() },
    ])
    persist()
    return HttpResponse.json(findCustomer(c.id))
  }),

  /* Segments */
  http.get(api('/crm/segments'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['customers.view', 'loyalty.view'])
    return HttpResponse.json(
      db.people.crm.segments.map((s) => ({ ...s, count: audienceOf(s.filters).length })),
    )
  }),

  http.post(api('/crm/segments'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'customers.edit')
    const body = (await request.json()) as Pick<Segment, 'nameEn' | 'nameAr' | 'filters'>
    if (!body.nameEn?.trim())
      return fail(422, 'VALIDATION', 'Name is required.', { nameEn: 'validation.required' })
    const segment: Segment = {
      id: uid('seg'),
      nameEn: body.nameEn.trim(),
      nameAr: body.nameAr?.trim() || body.nameEn.trim(),
      filters: body.filters,
      isSystem: false,
      createdAt: new Date().toISOString(),
    }
    db.people.crm.segments.push(segment)
    audit(actor, 'created', 'customers', { id: segment.id, label: `Segment · ${segment.nameEn}` })
    persist()
    return HttpResponse.json(
      { ...segment, count: audienceOf(segment.filters).length },
      { status: 201 },
    )
  }),

  http.delete(api('/crm/segments/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'customers.edit')
    const s = db.people.crm.segments.find((x) => x.id === String(params.id))
    if (!s) return fail(404, 'NOT_FOUND', 'Segment not found.')
    if (s.isSystem) return fail(409, 'SEGMENT_LOCKED', 'Built-in segments cannot be deleted.')
    db.people.crm.segments = db.people.crm.segments.filter((x) => x.id !== s.id)
    audit(actor, 'deleted', 'customers', { id: s.id, label: `Segment · ${s.nameEn}` })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /* Reservations */
  http.get(api('/reservations'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'reservations.view')
    const url = new URL(request.url)
    return HttpResponse.json(
      applyListQuery(db.people.reservations, url, {
        search: (r) => [r.name, r.phone, r.code, r.notes],
        filters: {
          status: { type: 'in', get: (r) => r.status },
          branch: { type: 'in', get: (r) => r.branchId },
          source: { type: 'in', get: (r) => r.source },
          occasion: { type: 'in', get: (r) => r.occasion },
          date: { type: 'dateRange', get: (r) => new Date(startMs(r)).toISOString() },
          partySize: { type: 'numberRange', get: (r) => r.partySize },
        },
        sorters: {
          date: (r) => `${r.date}T${r.time}`,
          name: (r) => r.name,
          partySize: (r) => r.partySize,
          status: (r) => r.status,
          createdAt: (r) => r.createdAt,
        },
        defaultSort: [{ id: 'date', desc: false }],
      }),
    )
  }),

  http.get(api('/reservations/timeline'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'reservations.view')
    const url = new URL(request.url)
    const date = url.searchParams.get('date') || dayKey()
    const branchId =
      url.searchParams.get('branchId') ||
      db.branches.find((b) => b.isMain)?.id ||
      db.branches[0]!.id
    const timeline: ReservationTimeline = {
      date,
      branchId,
      tables: branchTables(branchId),
      reservations: db.people.reservations
        .filter((r) => r.branchId === branchId && r.date === date)
        .sort((a, b) => a.time.localeCompare(b.time)),
      open: OPEN_TIME,
      close: CLOSE_TIME,
    }
    return HttpResponse.json(timeline)
  }),

  http.get(api('/reservations/availability'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'reservations.view')
    const p = new URL(request.url).searchParams
    return HttpResponse.json(
      suggestTables({
        branchId: p.get('branchId') ?? '',
        date: p.get('date') || dayKey(),
        time: p.get('time') || '19:00',
        durationMinutes: Number(p.get('duration')) || 90,
        partySize: Number(p.get('partySize')) || 2,
        exceptId: p.get('exceptId') || undefined,
      }),
    )
  }),

  http.post(api('/reservations'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'reservations.create')
    const body = (await request.json()) as ReservationPayload
    const phone = `+971${body.phone}`
    let tableIds = body.tableIds
    if (!tableIds.length) {
      const best = suggestTables({ ...body })[0]
      tableIds = best ? [best.id] : []
    }
    assertTablesFree(tableIds, body)
    const now = new Date().toISOString()
    const number = db.people.nextReservationNumber++
    const customerId = body.customerId ?? allCustomers().find((c) => c.phone === phone)?.id ?? null
    const r: Reservation = {
      id: `rsv_${number}`,
      code: `RSV-${number}`,
      branchId: body.branchId,
      customerId,
      name: body.name,
      phone,
      partySize: body.partySize,
      date: body.date,
      time: body.time,
      durationMinutes: body.durationMinutes,
      tableIds,
      tableNumbers: tableNumbers(tableIds),
      areaId: db.shop.tables.find((t) => t.id === tableIds[0])?.areaId ?? null,
      occasion: body.occasion,
      notes: body.notes,
      status: body.status,
      deposit:
        body.depositAmount > 0
          ? { amount: body.depositAmount, status: 'pending' }
          : { amount: 0, status: 'none' },
      source: body.source,
      messages: [],
      createdAt: now,
      updatedAt: now,
    }
    db.people.reservations.push(r)
    if (r.date === dayKey())
      db.notifications.unshift({
        id: uid('ntf'),
        kind: 'reservation',
        params: { guests: r.partySize, time: r.time },
        createdAt: now,
        read: false,
        link: `/reservations?tab=timeline&day=${r.date}&branch=${r.branchId}`,
      })
    audit(actor, 'created', 'reservations', { id: r.id, label: `${r.code} · ${r.name}` }, [
      { field: 'date', before: null, after: `${r.date} ${r.time}` },
      { field: 'partySize', before: null, after: r.partySize },
    ])
    persist()
    return HttpResponse.json(r, { status: 201 })
  }),

  /** Full edit from the form, or a partial move/resize from the timeline. */
  http.patch(api('/reservations/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'reservations.edit')
    const r = findReservation(String(params.id))
    const body = (await request.json()) as Partial<ReservationPayload>
    const next: Reservation = {
      ...r,
      ...(body.branchId ? { branchId: body.branchId } : {}),
      ...(body.name ? { name: body.name } : {}),
      ...(body.phone ? { phone: `+971${body.phone}` } : {}),
      ...(body.partySize ? { partySize: body.partySize } : {}),
      ...(body.date ? { date: body.date } : {}),
      ...(body.time ? { time: body.time } : {}),
      ...(body.durationMinutes ? { durationMinutes: body.durationMinutes } : {}),
      ...(body.occasion ? { occasion: body.occasion } : {}),
      ...(body.notes != null ? { notes: body.notes } : {}),
      ...(body.status ? { status: body.status } : {}),
      ...(body.source ? { source: body.source } : {}),
      ...(body.customerId !== undefined ? { customerId: body.customerId } : {}),
      updatedAt: new Date().toISOString(),
    }
    if (body.tableIds) {
      next.tableIds = body.tableIds
      next.tableNumbers = tableNumbers(body.tableIds)
      next.areaId = db.shop.tables.find((t) => t.id === body.tableIds![0])?.areaId ?? null
    }
    if (body.depositAmount != null)
      next.deposit =
        body.depositAmount > 0
          ? {
              amount: body.depositAmount,
              status: r.deposit.status === 'none' ? 'pending' : r.deposit.status,
            }
          : { amount: 0, status: 'none' }
    assertTablesFree(next.tableIds, next, r.id)
    const changes = diff(r, next, [
      'date',
      'time',
      'durationMinutes',
      'partySize',
      'status',
      'name',
    ])
    if (JSON.stringify(r.tableNumbers) !== JSON.stringify(next.tableNumbers))
      changes.push({
        field: 'tables',
        before: r.tableNumbers.map(String),
        after: next.tableNumbers.map(String),
      })
    Object.assign(r, next)
    audit(actor, 'updated', 'reservations', { id: r.id, label: `${r.code} · ${r.name}` }, changes)
    persist()
    return HttpResponse.json(r)
  }),

  http.post(api('/reservations/:id/status'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'reservations.edit')
    const r = findReservation(String(params.id))
    const { status } = (await request.json()) as { status: ReservationStatus }
    const before = r.status
    r.status = status
    r.updatedAt = new Date().toISOString()
    if (status === 'cancelled' && r.deposit.status === 'paid') r.deposit.status = 'refunded'
    audit(actor, 'updated', 'reservations', { id: r.id, label: `${r.code} · ${r.name}` }, [
      { field: 'status', before, after: status },
    ])
    persist()
    return HttpResponse.json(r)
  }),

  /** Logs a WhatsApp / SMS message (the integration itself is a placeholder). */
  http.post(api('/reservations/:id/message'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, ['reservations.edit', 'reservations.create'])
    const r = findReservation(String(params.id))
    const body = (await request.json()) as { channel: MessageChannel; template: MessageTemplate }
    r.messages.unshift({
      channel: body.channel,
      template: body.template,
      at: new Date().toISOString(),
      by: actor.name,
    })
    persist()
    return HttpResponse.json(r)
  }),

  http.delete(api('/reservations/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'reservations.delete')
    const r = findReservation(String(params.id))
    db.people.reservations = db.people.reservations.filter((x) => x.id !== r.id)
    audit(actor, 'deleted', 'reservations', { id: r.id, label: `${r.code} · ${r.name}` })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /* Waitlist */
  http.get(api('/waitlist'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'reservations.view')
    const branchId = new URL(request.url).searchParams.get('branchId')
    const since = Date.now() - 12 * 60 * MIN
    return HttpResponse.json(
      db.people.waitlist
        .filter(
          (w) =>
            (!branchId || w.branchId === branchId) &&
            (w.status === 'waiting' || Date.parse(w.addedAt) > since),
        )
        .sort((a, b) => a.addedAt.localeCompare(b.addedAt)),
    )
  }),

  http.post(api('/waitlist'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'reservations.create')
    const body = (await request.json()) as WaitlistPayload & { branchId: string }
    const entry: WaitlistEntry = {
      id: uid('wl'),
      branchId: body.branchId,
      name: body.name,
      phone: `+971${body.phone}`,
      partySize: body.partySize,
      quotedMinutes: body.quotedMinutes,
      addedAt: new Date().toISOString(),
      status: 'waiting',
      notes: body.notes,
    }
    db.people.waitlist.push(entry)
    audit(actor, 'created', 'reservations', { id: entry.id, label: `Waitlist · ${entry.name}` })
    persist()
    return HttpResponse.json(entry, { status: 201 })
  }),

  http.patch(api('/waitlist/:id'), async ({ request, params }) => {
    await simulate('write')
    requirePermission(request, 'reservations.edit')
    const entry = db.people.waitlist.find((w) => w.id === String(params.id))
    if (!entry) return fail(404, 'NOT_FOUND', 'Waitlist entry not found.')
    const body = (await request.json()) as { status: WaitlistEntry['status'] }
    entry.status = body.status
    persist()
    return HttpResponse.json(entry)
  }),

  /* Loyalty program */
  http.get(api('/loyalty/settings'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['loyalty.view', 'settings.view'])
    return HttpResponse.json(db.people.loyalty)
  }),

  http.put(api('/loyalty/settings'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, ['loyalty.edit', 'settings.edit'])
    const body = (await request.json()) as LoyaltySettings
    const before = db.people.loyalty
    db.people.loyalty = body
    // Tier thresholds may have moved: re-rank app members
    for (const c of db.shop.customers) c.tier = tierFor(c.lifetimePoints)
    audit(actor, 'updated', 'loyalty', { id: 'loyalty_program', label: 'Loyalty program' }, [
      ...diff(before, body, [
        'enabled',
        'pointsPerAed',
        'pointsPerAedRedeemed',
        'expiryMonths',
        'welcomePoints',
      ]),
      ...body.tiers
        .map((t) => ({
          field: `tier.${t.key}`,
          before: before.tiers.find((x) => x.key === t.key)?.threshold ?? null,
          after: t.threshold,
        }))
        .filter((c) => c.before !== c.after),
    ])
    persist()
    return HttpResponse.json(body)
  }),

  http.get(api('/loyalty/summary'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['loyalty.view', 'dashboard.view'])
    const list = allCustomers()
    const outstanding = list.reduce((s, c) => s + c.points, 0)
    const monthStart = `${dayKey().slice(0, 7)}-01`
    let earned = 0
    let redeemed = 0
    for (const o of db.orders) {
      if (dayKey(Date.parse(o.createdAt)) < monthStart) continue
      earned += o.pointsEarned ?? 0
    }
    for (const txs of Object.values(db.shop.loyalty))
      for (const tx of txs)
        if (tx.type === 'redeemed' && dayKey(Date.parse(tx.createdAt)) >= monthStart)
          redeemed += Math.abs(tx.points)
    return HttpResponse.json({
      members: list.length,
      tiers: Object.fromEntries(
        db.people.loyalty.tiers.map((t) => [t.key, list.filter((c) => c.tier === t.key).length]),
      ),
      pointsOutstanding: outstanding,
      liability: round2(outstanding / (db.people.loyalty.pointsPerAedRedeemed || 10)),
      earnedThisMonth: earned,
      redeemedThisMonth: redeemed,
    })
  }),

  /* Promo codes (Phase 2 promos + admin rules) */
  http.get(api('/promos'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['loyalty.view', 'customers.view'])
    return HttpResponse.json(adminPromos())
  }),

  http.get(api('/promos/:code/stats'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'loyalty.view')
    const code = String(params.code)
    const promo = adminPromos().find((p) => p.code === code)
    if (!promo) return fail(404, 'NOT_FOUND', 'Promo code not found.')
    const today = dayKey()
    const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29))
    const daily = new Map(days.map((d) => [d, { date: d, uses: 0, discount: 0, revenue: 0 }]))
    const byCustomer = new Map<string, { name: string; uses: number; discount: number }>()
    for (const o of db.orders) {
      if (o.promoCode !== code || o.status === 'cancelled') continue
      const d = daily.get(dayKey(Date.parse(o.createdAt)))
      if (d) {
        d.uses++
        d.discount = round2(d.discount + o.promoDiscount)
        d.revenue = round2(d.revenue + o.totals.total)
      }
      const key = o.customer?.id ?? o.customer?.phone ?? 'guest'
      const c = byCustomer.get(key) ?? { name: o.customer?.name || '—', uses: 0, discount: 0 }
      c.uses++
      c.discount = round2(c.discount + o.promoDiscount)
      byCustomer.set(key, c)
    }
    return HttpResponse.json({
      promo,
      daily: [...daily.values()],
      topCustomers: [...byCustomer.values()].sort((a, b) => b.uses - a.uses).slice(0, 8),
    })
  }),

  http.post(api('/promos'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'loyalty.create')
    const body = (await request.json()) as PromoPayload
    if (db.shop.promos.some((p) => p.code === body.code))
      return fail(409, 'PROMO_CODE_TAKEN', 'This code already exists.', {
        code: 'crm.errors.promoTaken',
      })
    const { promo, rules } = splitPromo(body, new Date().toISOString())
    db.shop.promos.push(promo)
    db.people.promoRules[promo.code] = rules
    audit(actor, 'created', 'loyalty', { id: promo.code, label: `Promo ${promo.code}` }, [
      {
        field: 'value',
        before: null,
        after: `${promo.value}${promo.type === 'percent' ? '%' : ' AED'}`,
      },
    ])
    persist()
    return HttpResponse.json(
      adminPromos().find((p) => p.code === promo.code),
      { status: 201 },
    )
  }),

  http.put(api('/promos/:code'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'loyalty.edit')
    const code = String(params.code)
    const index = db.shop.promos.findIndex((p) => p.code === code)
    if (index < 0) return fail(404, 'NOT_FOUND', 'Promo code not found.')
    const body = (await request.json()) as PromoPayload
    const before = db.shop.promos[index]!
    const { promo, rules } = splitPromo(
      { ...body, code },
      db.people.promoRules[code]?.createdAt ?? new Date().toISOString(),
    )
    db.shop.promos[index] = promo
    db.people.promoRules[code] = rules
    audit(
      actor,
      'updated',
      'loyalty',
      { id: code, label: `Promo ${code}` },
      diff(before, promo, ['type', 'value', 'minOrder', 'maxDiscount', 'expiresAt']),
    )
    persist()
    return HttpResponse.json(adminPromos().find((p) => p.code === code))
  }),

  http.post(api('/promos/:code/toggle'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'loyalty.edit')
    const code = String(params.code)
    const promo = adminPromos().find((p) => p.code === code)
    if (!promo) return fail(404, 'NOT_FOUND', 'Promo code not found.')
    const { active } = (await request.json()) as { active: boolean }
    db.people.promoRules[code] = {
      active,
      startsAt: promo.startsAt,
      maxUses: promo.maxUses,
      perCustomerLimit: promo.perCustomerLimit,
      channels: promo.channels,
      createdAt: promo.createdAt,
    }
    audit(actor, 'updated', 'loyalty', { id: code, label: `Promo ${code}` }, [
      { field: 'active', before: promo.active, after: active },
    ])
    persist()
    return HttpResponse.json(adminPromos().find((p) => p.code === code))
  }),

  http.delete(api('/promos/:code'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'loyalty.delete')
    const code = String(params.code)
    if (!db.shop.promos.some((p) => p.code === code))
      return fail(404, 'NOT_FOUND', 'Promo code not found.')
    if (promoUsage(code).uses > 0)
      return fail(409, 'PROMO_IN_USE', 'This code was already used. Pause it instead.')
    db.shop.promos = db.shop.promos.filter((p) => p.code !== code)
    delete db.people.promoRules[code]
    audit(actor, 'deleted', 'loyalty', { id: code, label: `Promo ${code}` })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /* Marketing campaigns */
  http.get(api('/marketing/campaigns'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['customers.view', 'loyalty.view'])
    releaseScheduled()
    return HttpResponse.json(
      [...db.people.campaigns].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    )
  }),

  /** Audience size for a filter set (opted-in customers only). */
  http.post(api('/marketing/audience'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['customers.view', 'loyalty.view'])
    const { filters } = (await request.json()) as { filters: Record<string, string> }
    const list = audienceOf(filters, true)
    return HttpResponse.json({
      count: list.length,
      sample: list.slice(0, 3).map((c) => ({ name: c.name, points: c.points, tier: c.tier })),
    })
  }),

  http.post(api('/marketing/campaigns'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, ['customers.edit', 'loyalty.edit'])
    const body = (await request.json()) as CampaignPayload
    const now = Date.now()
    const campaign: Campaign = {
      id: uid('cmp'),
      name: body.name,
      segmentId: body.segmentId,
      filters: body.filters,
      channel: body.channel,
      subject: body.subject,
      templateEn: body.templateEn,
      templateAr: body.templateAr,
      promoCode: body.promoCode,
      status: body.sendMode === 'later' ? 'scheduled' : 'draft',
      scheduledFor: body.sendMode === 'later' ? new Date(body.scheduledFor).toISOString() : null,
      sentAt: null,
      stats: {
        audience: audienceOf(body.filters, true).length,
        sent: 0,
        delivered: 0,
        opened: 0,
        clicked: 0,
        failed: 0,
      },
      createdAt: new Date(now).toISOString(),
      createdBy: { id: actor.id, name: actor.name },
    }
    if (body.sendMode === 'now') simulateSend(campaign, now)
    db.people.campaigns.unshift(campaign)
    audit(
      actor,
      campaign.status === 'sent' ? 'sent' : 'created',
      'customers',
      { id: campaign.id, label: `Campaign · ${campaign.name}` },
      [{ field: 'audience', before: null, after: campaign.stats.audience }],
    )
    persist()
    return HttpResponse.json(campaign, { status: 201 })
  }),

  http.post(api('/marketing/campaigns/:id/send'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, ['customers.edit', 'loyalty.edit'])
    const c = db.people.campaigns.find((x) => x.id === String(params.id))
    if (!c) return fail(404, 'NOT_FOUND', 'Campaign not found.')
    if (c.status === 'sent') return fail(409, 'CAMPAIGN_SENT', 'This campaign was already sent.')
    simulateSend(c)
    audit(actor, 'sent', 'customers', { id: c.id, label: `Campaign · ${c.name}` }, [
      { field: 'sent', before: 0, after: c.stats.sent },
    ])
    persist()
    return HttpResponse.json(c)
  }),

  http.delete(api('/marketing/campaigns/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, ['customers.edit', 'loyalty.edit'])
    const c = db.people.campaigns.find((x) => x.id === String(params.id))
    if (!c) return fail(404, 'NOT_FOUND', 'Campaign not found.')
    if (c.status === 'sent')
      return fail(409, 'CAMPAIGN_SENT', 'Sent campaigns are kept for reporting.')
    db.people.campaigns = db.people.campaigns.filter((x) => x.id !== c.id)
    audit(actor, 'deleted', 'customers', { id: c.id, label: `Campaign · ${c.name}` })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /* Reviews */
  http.get(api('/reviews'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'customers.view')
    const url = new URL(request.url)
    return HttpResponse.json(
      applyListQuery(allReviews(), url, {
        search: (r) => [r.customerName, r.comment, r.orderNumber],
        filters: {
          source: { type: 'in', get: (r) => r.source },
          rating: { type: 'in', get: (r) => r.rating },
          branch: { type: 'in', get: (r) => r.branchId },
          resolved: { type: 'in', get: (r) => (r.resolved ? 'yes' : 'no') },
          replied: { type: 'in', get: (r) => (r.reply ? 'yes' : 'no') },
          createdAt: { type: 'dateRange', get: (r) => r.createdAt },
        },
        sorters: {
          createdAt: (r) => r.createdAt,
          rating: (r) => r.rating,
          customerName: (r) => r.customerName,
        },
        defaultSort: [{ id: 'createdAt', desc: true }],
      }),
    )
  }),

  http.get(api('/reviews/summary'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['customers.view', 'dashboard.view', 'reports.view'])
    return HttpResponse.json(reviewSummary(reviewsIn(new URL(request.url))))
  }),

  http.post(api('/reviews/:id/reply'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'customers.edit')
    const { text } = (await request.json()) as { text: string }
    if (!text?.trim())
      return fail(422, 'VALIDATION', 'Reply is required.', { text: 'validation.required' })
    const review = setReviewState(String(params.id), {
      reply: { text: text.trim(), by: actor.name, at: new Date().toISOString() },
    })
    audit(
      actor,
      'updated',
      'customers',
      { id: review.id, label: `Review · ${review.customerName}` },
      [{ field: 'reply', before: null, after: text.trim() }],
    )
    persist()
    return HttpResponse.json(review)
  }),

  http.post(api('/reviews/:id/resolve'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'customers.edit')
    const { resolved } = (await request.json()) as { resolved: boolean }
    const review = setReviewState(String(params.id), {
      resolved,
      resolvedAt: resolved ? new Date().toISOString() : null,
    })
    audit(
      actor,
      'updated',
      'customers',
      { id: review.id, label: `Review · ${review.customerName}` },
      [{ field: 'resolved', before: !resolved, after: resolved }],
    )
    persist()
    return HttpResponse.json(review)
  }),
]

function splitPromo(body: PromoPayload, createdAt: string): { promo: Promo; rules: PromoRules } {
  return {
    promo: {
      code: body.code,
      type: body.type,
      value: body.value,
      minOrder: body.minOrder,
      maxDiscount: body.type === 'percent' ? body.maxDiscount : null,
      expiresAt: body.expiresAt ? new Date(`${body.expiresAt}T23:59:59+04:00`).toISOString() : null,
      orderTypes: body.orderTypes.length && body.orderTypes.length < 3 ? body.orderTypes : null,
      descriptionEn: body.descriptionEn,
      descriptionAr: body.descriptionAr,
    },
    rules: {
      active: body.active,
      startsAt: body.startsAt ? new Date(`${body.startsAt}T00:00:00+04:00`).toISOString() : null,
      maxUses: body.maxUses,
      perCustomerLimit: body.perCustomerLimit,
      channels: body.channels,
      createdAt,
    },
  }
}
