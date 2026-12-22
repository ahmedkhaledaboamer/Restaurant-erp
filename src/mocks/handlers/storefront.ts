import { http, HttpResponse } from 'msw'
import { evaluatePromo } from '@/features/cart/lib/pricing'
import type {
  MenuResponse,
  OrderType,
  TableRequestResult,
  TableRequestType,
} from '@/features/customer-menu/schemas/menu.schema'
import { ORDER_TYPES } from '@/features/customer-menu/schemas/menu.schema'
import { listedMenu } from '../back-office/menu'
import { db, persist } from '../db'
import { promoRuleError } from '../people/crm'
import { emit } from '../ops/core'
import { findTable, optionalCustomer, publicRestaurant, publicTable } from '../shop'
import { fail, simulate, uid } from '../utils'

const api = (path: string) => `*/api${path}`

/** Seconds a table must wait between two requests of the same type */
const REQUEST_COOLDOWN = 60

export function findPromo(code: string, orderType: OrderType, subtotal: number | null) {
  const promo = db.shop.promos.find((p) => p.code === code.trim().toUpperCase())
  if (!promo) throw fail(404, 'PROMO_INVALID', 'This promo code does not exist.')
  // Without a subtotal, the minimum is not checked (Infinity always meets it)
  const { status, shortfall } = evaluatePromo(promo, subtotal ?? Infinity, orderType, new Date())
  if (status === 'expired') throw fail(422, 'PROMO_EXPIRED', 'This promo code has expired.')
  if (status === 'notForOrderType')
    throw fail(
      422,
      'PROMO_NOT_FOR_ORDER_TYPE',
      'This code is not valid for this order type.',
      undefined,
      {
        orderTypes: promo.orderTypes,
      },
    )
  if (status === 'minNotMet')
    throw fail(422, 'PROMO_MIN_ORDER', 'Add more items to use this code.', undefined, {
      minOrder: promo.minOrder,
      shortfall,
    })
  return promo
}

/**
 * GOLD20 lives in the Gold wallet: only Gold members may use it. Admin rules from the promo
 * manager (paused, start date, online channel, usage limits) apply to every code.
 */
export function assertPromoAllowed(code: string, request: Request) {
  const customer = optionalCustomer(request)
  const rules = db.people.promoRules[code]
  if (rules && !rules.channels.includes('web'))
    throw fail(422, 'PROMO_NOT_FOR_CHANNEL', 'This code cannot be used online.')
  const ruleError = promoRuleError(code, customer?.id ?? null)
  if (ruleError === 'PROMO_INACTIVE')
    throw fail(422, 'PROMO_INACTIVE', 'This promo code is not active.')
  if (ruleError === 'PROMO_USAGE_LIMIT')
    throw fail(422, 'PROMO_USAGE_LIMIT', 'This promo code has reached its usage limit.')
  if (ruleError === 'PROMO_CUSTOMER_LIMIT')
    throw fail(422, 'PROMO_CUSTOMER_LIMIT', 'You have already used this code.')
  if (code !== 'GOLD20') return
  if (!customer || customer.tier !== 'gold')
    throw fail(403, 'PROMO_MEMBERS_ONLY', 'This code is for Gold members.')
}

export const storefrontHandlers = [
  http.get(api('/public/menu'), async () => {
    await simulate()
    // Menu management decides what is listed (hidden items, branches, weekdays)
    const { categories, items } = listedMenu(db)
    const body: MenuResponse = {
      restaurant: publicRestaurant(),
      categories,
      items,
      offers: db.menu.offers.filter((o) => !o.itemId || items.some((i) => i.id === o.itemId)),
    }
    return HttpResponse.json(body)
  }),

  http.get(api('/public/menu/items/:id'), async ({ params }) => {
    await simulate()
    const item = listedMenu(db).items.find((i) => i.id === params.id)
    if (!item) throw fail(404, 'ITEM_NOT_FOUND', 'This item is no longer on the menu.')
    return HttpResponse.json(item)
  }),

  http.get(api('/public/delivery-zones'), async () => {
    await simulate()
    return HttpResponse.json(db.shop.zones)
  }),

  /**
   * Checks that a code exists, has not expired and fits the order type. The minimum order is
   * not checked here: the cart keeps the code and shows "add AED x more" live as it changes.
   */
  http.post(api('/public/promos/validate'), async ({ request }) => {
    await simulate('write')
    const body = (await request.json()) as { code?: string; orderType?: OrderType }
    const code = (body.code ?? '').trim()
    if (!code) throw fail(422, 'PROMO_INVALID', 'Enter a promo code.')
    const orderType = ORDER_TYPES.includes(body.orderType as OrderType)
      ? body.orderType!
      : 'delivery'
    const promo = findPromo(code, orderType, null)
    assertPromoAllowed(promo.code, request)
    return HttpResponse.json(promo)
  }),

  http.get(api('/public/tables/:token'), async ({ params }) => {
    await simulate()
    return HttpResponse.json(publicTable(findTable(String(params.token))))
  }),

  http.post(api('/public/tables/:token/requests'), async ({ params, request }) => {
    await simulate('write')
    const table = findTable(String(params.token))
    const { type } = (await request.json()) as { type?: TableRequestType }
    if (type !== 'waiter' && type !== 'bill')
      throw fail(422, 'VALIDATION_ERROR', 'Unknown request type.')

    const now = Date.now()
    const last = table.lastRequests[type]
    if (last) {
      const elapsed = Math.floor((now - new Date(last).getTime()) / 1000)
      if (elapsed < REQUEST_COOLDOWN)
        throw fail(
          429,
          'REQUEST_COOLDOWN',
          'Please wait a moment before asking again.',
          undefined,
          {
            retryAfter: REQUEST_COOLDOWN - elapsed,
          },
        )
    }
    const createdAt = new Date(now).toISOString()
    table.lastRequests[type] = createdAt
    if (type === 'bill' && table.session) table.session.billRequestedAt = createdAt
    // Staff see it on the floor plan (pulse) and in the waiter inbox
    for (const call of db.ops.calls)
      if (call.tableId === table.id && call.type === type && !call.doneAt) call.doneAt = createdAt
    db.ops.calls.push({
      id: uid('call'),
      tableId: table.id,
      branchId: table.branchId,
      type,
      at: createdAt,
      doneAt: null,
      doneBy: null,
    })
    emit('tableCall', { table, data: { type } })
    persist()
    const result: TableRequestResult = { type, createdAt, cooldownSeconds: REQUEST_COOLDOWN }
    return HttpResponse.json(result, { status: 201 })
  }),
]
