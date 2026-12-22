/** Storefront helpers for the mock handlers (customer auth, order status, public views). */
import {
  GOLD_THRESHOLD,
  type Customer,
  type LoyaltySummary,
} from '@/features/customer-account/schemas/customer.schema'
import { allocate } from '@/features/cart/lib/pricing'
import type {
  PublicRestaurant,
  PublicTable,
  TableRound,
} from '@/features/customer-menu/schemas/menu.schema'
import type { CustomerOrder } from '@/features/order-tracking/schemas/order.schema'
import type { Order } from '@/features/orders/schemas/order.schema'
import { db } from './db'
import { tierFor } from './people/crm'
import { advanceAutopilot } from './ops/autopilot'
import { tableOrders } from './ops/core'
import { toCustomerOrder } from './ops/storefront-orders'
import { coverImage } from './seed/menu'
import { type TableRecord, toPublicBranch } from './seed/storefront'
import { fail } from './utils'

/* ─── Customer session ──────────────────────────────────────────────────── */

export const customerTokenFor = (id: string) => `cust.${id}.${Date.now().toString(36)}`

export function optionalCustomer(request: Request): Customer | null {
  const header = request.headers.get('Authorization') ?? ''
  const id = header.match(/^Bearer cust\.([^.]+)\./)?.[1]
  return id ? (db.shop.customers.find((c) => c.id === id) ?? null) : null
}

export function requireCustomer(request: Request): Customer {
  const customer = optionalCustomer(request)
  if (!customer) throw fail(401, 'UNAUTHORIZED', 'Please sign in again.')
  return customer
}

/** Applies a points change; earning also counts toward the tier (thresholds from loyalty settings). */
export function addPoints(customer: Customer, points: number) {
  customer.points = Math.max(0, customer.points + points)
  if (points > 0) customer.lifetimePoints += points
  customer.tier = tierFor(customer.lifetimePoints)
}

export function loyaltySummary(customer: Customer): LoyaltySummary {
  const hasOrders = db.orders.some((o) => o.customer?.id === customer.id)
  const codes = [...(db.shop.coupons[customer.id] ?? []), ...(hasOrders ? [] : ['WELCOME10'])]
  const now = Date.now()
  return {
    points: customer.points,
    lifetimePoints: customer.lifetimePoints,
    tier: customer.tier,
    nextTier: customer.tier === 'gold' ? null : 'gold',
    pointsToNextTier: Math.max(
      0,
      (db.people.loyalty.tiers.find((t) => t.key === 'gold')?.threshold ?? GOLD_THRESHOLD) -
        customer.lifetimePoints,
    ),
    pointsValue: Math.floor(customer.points / (db.people.loyalty.pointsPerAedRedeemed || 10)),
    history: db.shop.loyalty[customer.id] ?? [],
    coupons: db.shop.promos.filter(
      (p) => codes.includes(p.code) && (!p.expiresAt || new Date(p.expiresAt).getTime() > now),
    ),
  }
}

/* ─── Orders ────────────────────────────────────────────────────────────── */

/** The customer's view of an order (moves the demo autopilot forward first). */
export function customerView(order: Order): CustomerOrder {
  advanceAutopilot(order)
  const branch = db.branches.find((b) => b.id === order.branchId)!
  const table = order.tableId ? db.shop.tables.find((t) => t.id === order.tableId) : undefined
  return toCustomerOrder(order, {
    branch: toPublicBranch(branch),
    tableToken: table?.token ?? null,
    image: (itemId) => db.menu.items.find((m) => m.id === itemId)?.images[0] ?? null,
  })
}

/** A table bill grows round by round (each QR checkout or waiter "send" is a round). */
function roundsOf(order: Order): TableRound[] {
  const active = order.items.filter((i) => i.kitchenStatus !== 'voided' && i.round > 0)
  const rounds = [...new Set(active.map((i) => i.round))].sort((a, b) => a - b)
  const weights = rounds.map((r) =>
    active.filter((i) => i.round === r).reduce((s, i) => s + i.unitPrice * i.quantity, 0),
  )
  const totals = allocate(order.totals.total, weights)
  return rounds.map((round, idx) => {
    const items = active.filter((i) => i.round === round)
    const status = items.every((i) => i.kitchenStatus === 'served')
      ? 'served'
      : items.some((i) => i.kitchenStatus !== 'new')
        ? 'preparing'
        : 'received'
    return {
      orderId: order.id,
      number: rounds.length > 1 ? `${order.number}·${round}` : order.number,
      createdAt: items[0]?.sentAt ?? order.createdAt,
      status,
      itemCount: items.reduce((n, i) => n + i.quantity, 0),
      total: totals[idx] ?? 0,
    }
  })
}

/* ─── Public views ──────────────────────────────────────────────────────── */

export function publicRestaurant(): PublicRestaurant {
  const p = db.profile
  return {
    nameEn: p.nameEn,
    nameAr: p.nameAr,
    logoUrl: p.logoUrl,
    cover: coverImage(),
    phone: p.phone,
    address: p.address,
    rating: db.shop.rating.average,
    reviewsCount: db.shop.rating.count,
    openingHours: p.openingHours,
    vatPercent: p.vatPercent,
    serviceChargePercent: p.serviceChargePercent,
    pricesIncludeVat: p.pricesIncludeVat,
    branches: db.branches.filter((b) => b.status === 'active').map(toPublicBranch),
  }
}

export function publicTable(table: TableRecord): PublicTable {
  const branch = db.branches.find((b) => b.id === table.branchId)!
  const session = table.session
  const orders = session ? tableOrders(table) : []
  orders.forEach((o) => advanceAutopilot(o))
  const rounds = orders.filter((o) => o.status !== 'cancelled').flatMap(roundsOf)
  const due = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + Math.round(o.totals.due * 100), 0)
  return {
    token: table.token,
    number: table.number,
    seats: table.seats,
    branch: toPublicBranch(branch),
    session: session
      ? {
          id: session.id,
          openedAt: session.openedAt,
          rounds,
          total: due / 100,
          billRequestedAt: session.billRequestedAt,
        }
      : null,
  }
}

export function findTable(token: string): TableRecord {
  const table = db.shop.tables.find((t) => t.token === token)
  if (!table) throw fail(404, 'TABLE_NOT_FOUND', 'This table QR code is not valid.')
  const branch = db.branches.find((b) => b.id === table.branchId)
  if (!branch || branch.status !== 'active')
    throw fail(410, 'TABLE_INACTIVE', 'This branch is not taking orders right now.')
  return table
}
