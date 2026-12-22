import { http, HttpResponse } from 'msw'
import { ORDER_TYPES } from '@/features/customer-menu/schemas/menu.schema'
import { calculateTotals } from '@/features/cart/lib/pricing'
import {
  isTerminalStatus,
  PAYMENT_METHODS,
  type PlaceOrderRequest,
  type RatingPayload,
} from '@/features/order-tracking/schemas/order.schema'
import { isOpenAt, nextOpening } from '@/lib/opening-hours'
import { db, persist } from '../db'
import {
  emit,
  nextOrderNumber,
  openTableOrder,
  pricingSettings,
  recalc,
  seatOrder,
} from '../ops/core'
import { createStorefrontOrder, onlinePayment, storefrontItems } from '../ops/storefront-orders'
import { pointsFor } from '../people/crm'
import type { TableRecord } from '../seed/storefront'
import { addPoints, customerView, findTable, optionalCustomer } from '../shop'
import { publicConfig } from '../system-config'
import { fail, simulate, uid } from '../utils'
import { assertPromoAllowed, findPromo } from './storefront'

const api = (path: string) => `*/api${path}`
const MIN = 60_000
const UAE_MOBILE = /^\+9715\d{8}$/

/** Scheduled orders: at least 20 minutes ahead, at most 3 days ahead, inside opening hours. */
const SLOT_LEAD_MIN = 15
const SLOT_MAX_DAYS = 3

function findOrder(id: string) {
  const order = db.orders.find((o) => o.id === id)
  if (!order) throw fail(404, 'ORDER_NOT_FOUND', 'We could not find this order.')
  return order
}

export const customerOrderHandlers = [
  http.post(api('/public/orders'), async ({ request }) => {
    await simulate('write')
    const body = (await request.json()) as Partial<PlaceOrderRequest>
    const customer = optionalCustomer(request)
    const now = new Date()
    const hours = db.profile.openingHours

    const orderType = body.orderType
    if (!orderType || !ORDER_TYPES.includes(orderType))
      throw fail(422, 'VALIDATION_ERROR', 'Choose how you want to receive your order.')
    if (!body.lines?.length) throw fail(422, 'EMPTY_CART', 'Your cart is empty.')
    // Settings → Channels & payments
    const offered = publicConfig()
    if (!offered.orderTypes[orderType])
      throw fail(422, 'ORDER_TYPE_DISABLED', 'This order type is not available right now.')

    /* Where the order goes */
    let table: TableRecord | null = null
    let zone = null
    let branchId = body.branchId ?? ''
    if (orderType === 'dineIn') {
      table = findTable(body.tableToken ?? '')
      branchId = table.branchId
    } else if (orderType === 'delivery') {
      if (!body.address) throw fail(422, 'VALIDATION_ERROR', 'Add a delivery address.')
      zone = db.shop.zones.find((z) => z.id === body.address!.zoneId) ?? null
      if (!zone) throw fail(422, 'ZONE_NOT_COVERED', 'We do not deliver to this area yet.')
      branchId = zone.branchId
    }
    const branch = db.branches.find((b) => b.id === branchId && b.status === 'active')
    if (!branch) throw fail(422, 'BRANCH_NOT_FOUND', 'This branch is not taking orders.')

    /* When */
    let scheduledFor: Date | null = null
    if (body.scheduledFor && orderType !== 'dineIn') {
      scheduledFor = new Date(body.scheduledFor)
      const ms = scheduledFor.getTime()
      if (
        Number.isNaN(ms) ||
        ms < now.getTime() + SLOT_LEAD_MIN * MIN ||
        ms > now.getTime() + SLOT_MAX_DAYS * 24 * 60 * MIN ||
        !isOpenAt(hours, scheduledFor)
      )
        throw fail(422, 'INVALID_SLOT', 'This time slot is no longer available.')
    } else if (!isOpenAt(hours, now)) {
      throw fail(422, 'RESTAURANT_CLOSED', 'We are closed right now.', undefined, {
        nextOpening: nextOpening(hours, now)?.toISOString() ?? null,
      })
    }

    /* Who */
    const contact = {
      name: (body.contact?.name ?? '').trim().slice(0, 60),
      phone: (body.contact?.phone ?? '').replace(/\s/g, ''),
    }
    if (orderType !== 'dineIn') {
      const fieldErrors: Record<string, string> = {}
      if (contact.name.length < 2) fieldErrors.name = 'validation.minChars2'
      if (!UAE_MOBILE.test(contact.phone)) fieldErrors.phone = 'validation.uaeMobile'
      if (Object.keys(fieldErrors).length)
        throw fail(422, 'VALIDATION_ERROR', 'Check your contact details.', fieldErrors)
    }

    /* Payment */
    const paymentMethod = body.paymentMethod
    if (!paymentMethod || !PAYMENT_METHODS.includes(paymentMethod))
      throw fail(422, 'VALIDATION_ERROR', 'Choose a payment method.')
    const payments = offered.payments
    const methodOn =
      paymentMethod === 'cash' && orderType === 'dineIn'
        ? payments.cash || payments.card
        : payments[paymentMethod]
    if (!methodOn)
      throw fail(422, 'PAYMENT_METHOD_DISABLED', 'This payment method is not available.')
    if (paymentMethod === 'online' && !/^\d{4}$/.test(body.cardLast4 ?? ''))
      throw fail(402, 'PAYMENT_DECLINED', 'The payment could not be completed.')
    // Demo: a card ending in 0002 is always declined, so the failure path can be tried
    if (paymentMethod === 'online' && body.cardLast4 === '0002')
      throw fail(402, 'PAYMENT_DECLINED', 'Your card was declined.')

    /* What — re-priced from the menu; client prices are never trusted */
    const settings = pricingSettings()
    const scheduled = scheduledFor?.toISOString() ?? null
    const probe = storefrontItems(
      { menu: db.menu.items, lines: body.lines, orderType, now, scheduledFor: scheduled },
      1,
      now.toISOString(),
    )
    if (probe.problems.length)
      throw fail(409, 'ITEM_UNAVAILABLE', 'Some items are no longer available.', undefined, {
        items: probe.problems,
      })

    const subtotal =
      probe.items.reduce((sum, l) => sum + Math.round(l.unitPrice * 100) * l.quantity, 0) / 100
    const promo = body.promoCode ? findPromo(body.promoCode, orderType, subtotal) : null
    if (promo) assertPromoAllowed(promo.code, request)

    if (zone && subtotal < zone.minOrder)
      throw fail(
        422,
        'BELOW_MINIMUM',
        'Your order is below the minimum for this area.',
        undefined,
        {
          minOrder: zone.minOrder,
          shortfall: Math.round((zone.minOrder - subtotal) * 100) / 100,
        },
      )

    const kitchenNote = (body.kitchenNote ?? '').trim().slice(0, 200)
    const existing = table ? openTableOrder(table) : null
    let order
    let points = 0

    if (existing && table) {
      /* Another round on the table's open bill: it goes straight to the kitchen */
      const round = Math.max(0, ...existing.items.map((i) => i.round)) + 1
      const { items } = storefrontItems(
        { menu: db.menu.items, lines: body.lines, orderType, now, scheduledFor: null },
        round,
        now.toISOString(),
      )
      const cart = calculateTotals({ lines: items, orderType, settings, promo, now })
      const before = existing.totals.total
      existing.items.push(...items)
      existing.promoDiscount = Math.round((existing.promoDiscount + cart.discount) * 100) / 100
      if (promo && cart.promoStatus === 'applied') existing.promoCode ??= promo.code
      if (kitchenNote) existing.notes = [existing.notes, kitchenNote].filter(Boolean).join(' · ')
      if (customer && !existing.customer)
        existing.customer = { id: customer.id, name: customer.name, phone: customer.phone }
      recalc(existing, now)
      if (paymentMethod === 'online') {
        const amount = Math.round((existing.totals.total - before) * 100) / 100
        if (amount > 0)
          existing.payments.push(onlinePayment(amount, now.toISOString(), body.cardLast4 ?? null))
        recalc(existing, now)
      }
      points = customer ? pointsFor(cart.total, customer.tier) : 0
      existing.pointsEarned += points
      order = existing
      emit('itemsAdded', { order, table, data: { round, source: 'qr', count: items.length } })
      emit('sent', { order, table, data: { round } })
    } else {
      const created = createStorefrontOrder({
        id: uid('ord'),
        number: nextOrderNumber(),
        now,
        menu: db.menu.items,
        settings,
        branchId: branch.id,
        orderType,
        table: table ? { id: table.id, number: table.number } : null,
        lines: body.lines,
        promo,
        zone,
        scheduledFor: scheduled,
        address:
          orderType === 'delivery' && body.address
            ? {
                zoneId: body.address.zoneId,
                building: body.address.building,
                apartment: body.address.apartment,
                street: body.address.street,
                landmark: body.address.landmark,
                lat: body.address.lat,
                lng: body.address.lng,
                label: body.address.label,
              }
            : null,
        contact,
        customerId: customer?.id ?? null,
        paymentMethod,
        cardLast4: body.cardLast4 ?? null,
        kitchenNote,
      })
      order = created.order
      points = customer ? pointsFor(order.totals.total, customer.tier) : 0
      order.pointsEarned = points
      if (table) seatOrder(table, order, now)
      db.orders.unshift(order)
      emit('created', { order, data: { source: order.source } })
      if (!scheduled) emit('sent', { order, data: { round: 1 } })
    }

    if (customer && points > 0) {
      ;(db.shop.loyalty[customer.id] ??= []).unshift({
        id: uid('ltx'),
        type: 'earned',
        points,
        orderNumber: order.number,
        descriptionEn: `Order ${order.number}`,
        descriptionAr: `الطلب ${order.number}`,
        createdAt: now.toISOString(),
      })
      addPoints(customer, points)
    }

    persist()
    return HttpResponse.json(customerView(order), { status: 201 })
  }),

  /** Order ids are unguessable, so a guest can track with the link alone. */
  http.get(api('/public/orders/:id'), async ({ params }) => {
    await simulate()
    return HttpResponse.json(customerView(findOrder(String(params.id))))
  }),

  http.post(api('/public/orders/:id/rating'), async ({ params, request }) => {
    await simulate('write')
    const order = findOrder(String(params.id))
    const view = customerView(order)
    if (!isTerminalStatus(view.status) || view.status === 'cancelled')
      throw fail(409, 'NOT_RATEABLE', 'You can rate the order once it is complete.')
    if (order.rating) throw fail(409, 'ALREADY_RATED', 'You have already rated this order.')

    const body = (await request.json()) as Partial<RatingPayload>
    const valid = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 5
    if (!valid(body.food) || !valid(body.service))
      throw fail(422, 'VALIDATION_ERROR', 'Choose a rating from 1 to 5 stars.')

    order.rating = {
      food: body.food!,
      service: body.service!,
      comment: (body.comment ?? '').trim().slice(0, 500),
      createdAt: new Date().toISOString(),
    }
    const { average, count } = db.shop.rating
    const score = (body.food! + body.service!) / 2
    db.shop.rating = {
      average: Math.round(((average * count + score) / (count + 1)) * 10) / 10,
      count: count + 1,
    }
    persist()
    return HttpResponse.json(customerView(order))
  }),
]
