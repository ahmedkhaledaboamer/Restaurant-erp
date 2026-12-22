/**
 * Operations: orders (POS, waiter, delivery), items, payments, refunds, approvals, the
 * order-event stream and small lookups (menu, drivers, customers).
 */
import { http, HttpResponse } from 'msw'
import { toAed, toFils } from '@/features/cart/lib/pricing'
import { lineNet } from '@/features/orders/lib/order-totals'
import {
  APPROVAL_PERMISSION,
  type ApprovalAction,
  type ApprovalRequest,
  type CustomerLookup,
  type OpsMenu,
  type OpsSettings,
  type StaffOptions,
} from '@/features/orders/schemas/ops.schema'
import {
  type Actor,
  type CreateOrderRequest,
  type Discount,
  fulfilmentFor,
  isOrderClosed,
  KITCHEN_STATUSES,
  type KitchenStatus,
  type NewItem,
  type Order,
  type OrderItem,
  ORDER_SOURCES,
  type PayRequest,
  POS_ORDER_TYPES,
  type RefundRequest,
  type VoidItemRequest,
} from '@/features/orders/schemas/order.schema'
import { listedMenu } from '../back-office/menu'
import { db, persist } from '../db'
import { tickAutopilot } from '../ops/autopilot'
import { liveServiceStatus, startLiveService } from '../ops/live-demo'
import { blankOrder, buildItems, type ItemProblem } from '../ops/builders'
import {
  actorOf,
  assertOpen,
  authorize,
  branchFor,
  can,
  consumeApproval,
  emit,
  findOrder,
  findTableById,
  MIN,
  nextOrderNumber,
  openShiftOf,
  openTableOrder,
  pricingSettings,
  recalc,
  seatOrder,
  touch,
} from '../ops/core'
import { driverList, orderRow } from '../ops/views'
import {
  applyListQuery,
  audit,
  currentUser,
  diff,
  fail,
  permissionsOf,
  requirePermission,
  simulate,
  uid,
} from '../utils'

const api = (path: string) => `*/api${path}`
const PHONE = /^\+9715\d{8}$/

const label = (order: Order) => ({ id: order.id, label: `Order #${order.number}` })

/** Keeps db.orders newest-first, even for orders replayed from an offline POS. */
function insertOrder(order: Order) {
  const index = db.orders.findIndex((o) => o.createdAt <= order.createdAt)
  if (index === -1) db.orders.push(order)
  else db.orders.splice(index, 0, order)
}

function unavailable(problems: ItemProblem[]) {
  return fail(409, 'ITEM_UNAVAILABLE', 'Some items are not available.', undefined, {
    items: problems,
  })
}

/**
 * Discounts over the limit (percent or AED) need a manager PIN; others need `pos.discount`.
 * Several discounts in one request (order + lines) are approved together with one PIN.
 */
function checkDiscount(
  request: Request,
  discounts: Discount | null | (Discount | null | undefined)[],
  approvalId: string | null | undefined,
): Actor | null {
  const list = (Array.isArray(discounts) ? discounts : [discounts]).filter((d): d is Discount =>
    Boolean(d && d.value > 0),
  )
  if (list.length === 0) return null
  const { discountLimitPercent, discountLimitAmount } = db.ops.settings
  const overLimit = list.some((d) =>
    d.type === 'percent' ? d.value > discountLimitPercent : d.value > discountLimitAmount,
  )
  if (overLimit) return consumeApproval(approvalId, 'discount')
  const user = currentUser(request)
  return can(user, 'pos.discount') ? null : consumeApproval(approvalId, 'discount')
}

function cleanDiscount(d: Discount | null | undefined, approvedBy: Actor | null): Discount | null {
  if (!d || !(d.value > 0)) return null
  return {
    type: d.type === 'amount' ? 'amount' : 'percent',
    value: Math.min(d.type === 'percent' ? 100 : 100_000, Math.round(d.value * 100) / 100),
    reason: String(d.reason ?? '').slice(0, 80),
    approvedBy: approvedBy?.name ?? null,
  }
}

function sendUnsent(order: Order, actor: Actor | null, now = new Date()) {
  const unsent = order.items.filter((i) => i.round === 0 && i.kitchenStatus !== 'voided')
  if (unsent.length === 0) return 0
  const round = Math.max(0, ...order.items.map((i) => i.round)) + 1
  for (const item of unsent) {
    item.round = round
    item.sentAt = now.toISOString()
  }
  order.sentAt ??= now.toISOString()
  order.heldAt = null
  emit('sent', {
    order,
    actor,
    data: {
      round,
      items: unsent.map((i) => `${i.quantity}× ${i.nameEn}`),
      stations: [...new Set(unsent.map((i) => i.station))],
    },
  })
  return round
}

const findItem = (order: Order, itemId: string) => {
  const item = order.items.find((i) => i.id === itemId)
  if (!item) throw fail(404, 'ITEM_NOT_FOUND', 'Item not found on this order.')
  return item
}

function setKitchenStatus(item: OrderItem, status: KitchenStatus, now: string) {
  item.kitchenStatus = status
  if (status === 'new') {
    item.startedAt = null
    item.readyAt = null
    item.servedAt = null
  }
  if (status === 'preparing') {
    item.startedAt ??= now
    item.readyAt = null
    item.servedAt = null
  }
  if (status === 'ready') {
    item.startedAt ??= now
    item.readyAt = now
    item.servedAt = null
  }
  if (status === 'served') {
    item.startedAt ??= now
    item.readyAt ??= now
    item.servedAt = now
  }
}

function requireAny(request: Request, permissions: Parameters<typeof requirePermission>[1]) {
  return requirePermission(request, permissions)
}

/** The demo action is for whoever runs the demo: owners, managers and settings editors. */
function requireDemoHost(request: Request) {
  const user = currentUser(request)
  const role = db.roles.find((r) => r.id === user.roleId)
  if (!can(user, 'settings.edit') && role?.key !== 'owner' && role?.key !== 'manager')
    throw fail(403, 'FORBIDDEN', 'Only an owner, a manager or a settings editor can do this.')
  return user
}

export const opsOrderHandlers = [
  /* ─── Event stream (polled by useOrderEvents) ─────────────────────────── */
  http.get(api('/ops/events'), async ({ request }) => {
    await simulate('stream')
    const user = currentUser(request)
    const url = new URL(request.url)
    const branchId = url.searchParams.get('branchId') || user.branchIds[0] || null
    const after = Number(url.searchParams.get('after') ?? 0)
    tickAutopilot()
    // Expire old manager approvals while we are here
    const cutoff = new Date(Date.now() - 10 * MIN).toISOString()
    db.ops.approvals = db.ops.approvals.filter((a) => a.expiresAt > cutoff)
    const events =
      after > 0
        ? db.ops.events
            .filter((e) => e.seq > after && (!e.branchId || e.branchId === branchId))
            .slice(-200)
        : []
    return HttpResponse.json({ events, cursor: db.ops.eventSeq })
  }),

  /* ─── Menu, drivers, customers ────────────────────────────────────────── */
  http.get(api('/ops/menu'), async ({ request }) => {
    await simulate()
    requireAny(request, ['pos.view', 'kds.view', 'tables.view', 'orders.view'])
    const { profile } = db
    // The POS shows what menu management lists for the cashier's branches
    const listed = listedMenu(db, { branchIds: currentUser(request).branchIds })
    const menu: OpsMenu = {
      categories: listed.categories,
      items: listed.items,
      restaurant: {
        nameEn: profile.nameEn,
        nameAr: profile.nameAr,
        logoUrl: profile.logoUrl,
        phone: profile.phone,
        address: profile.address,
        trn: profile.trn,
        currency: profile.currency,
      },
      pricing: pricingSettings(),
      zones: db.shop.zones,
      branches: db.branches.map((b) => ({
        id: b.id,
        code: b.code,
        nameEn: b.nameEn,
        nameAr: b.nameAr,
        address: b.address,
        phone: b.phone,
      })),
    }
    return HttpResponse.json(menu)
  }),

  http.get(api('/ops/settings'), async ({ request }) => {
    await simulate()
    requireAny(request, ['pos.view', 'kds.view', 'tables.view', 'orders.view'])
    return HttpResponse.json(db.ops.settings)
  }),

  /** Approval limits — edited on Settings → Limits & thresholds (audited). */
  http.put(api('/ops/settings'), async ({ request }) => {
    await simulate('write')
    const user = requireAny(request, ['settings.edit'])
    const body = (await request.json()) as Partial<OpsSettings>
    const fields = [
      'discountLimitPercent',
      'discountLimitAmount',
      'shiftDifferenceThreshold',
      'cashOutLimit',
    ] as const
    const next = { ...db.ops.settings }
    const fieldErrors: Record<string, string> = {}
    for (const field of fields) {
      const value = Number(body[field])
      const max = field === 'discountLimitPercent' ? 100 : 100_000
      if (!Number.isFinite(value) || value < 0 || value > max)
        fieldErrors[field] = 'validation.number'
      else next[field] = value
    }
    if (Object.keys(fieldErrors).length)
      throw fail(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', fieldErrors)
    audit(
      user,
      'updated',
      'settings',
      { id: 'ops_settings', label: 'POS approval limits' },
      diff(db.ops.settings, next, [...fields]),
    )
    db.ops.settings = next
    persist()
    return HttpResponse.json(next)
  }),

  http.post(api('/ops/menu/items/:id/availability'), async ({ params, request }) => {
    await simulate('write')
    const user = requireAny(request, ['pos.soldOut', 'menu.edit'])
    const item = db.menu.items.find((i) => i.id === params.id)
    if (!item) throw fail(404, 'ITEM_NOT_FOUND', 'Item not found.')
    const { isAvailable } = (await request.json()) as { isAvailable?: boolean }
    const before = item.isAvailable
    item.isAvailable = Boolean(isAvailable)
    audit(user, 'updated', 'menu', { id: item.id, label: item.nameEn }, [
      { field: 'isAvailable', before, after: item.isAvailable },
    ])
    emit('itemAvailability', {
      actor: actorOf(user),
      branchId: null,
      data: {
        itemId: item.id,
        name: item.nameEn,
        nameAr: item.nameAr,
        isAvailable: item.isAvailable,
      },
    })
    persist()
    return HttpResponse.json(item)
  }),

  http.get(api('/ops/drivers'), async ({ request }) => {
    await simulate()
    const user = requireAny(request, ['orders.view', 'pos.view'])
    const branch = branchFor(user, new URL(request.url).searchParams.get('branchId'))
    return HttpResponse.json(driverList(branch.id))
  }),

  /* ─── Demo action (mock API only): start a live service now ─── */

  http.get(api('/mock/live-service'), async ({ request }) => {
    await simulate()
    requireDemoHost(request)
    return HttpResponse.json(liveServiceStatus())
  }),

  http.post(api('/mock/live-service'), async ({ request }) => {
    await simulate('write')
    const user = requireDemoHost(request)
    const result = startLiveService()
    audit(user, 'created', 'orders', { id: result.branchId, label: 'Demo live service' })
    return HttpResponse.json(result)
  }),

  http.get(api('/ops/staff'), async ({ request }) => {
    await simulate()
    const user = requireAny(request, ['orders.view'])
    const cashiers = new Map<string, string>()
    const waiters = new Map<string, string>()
    for (const o of db.orders) {
      if (!user.branchIds.includes(o.branchId)) continue
      if (o.cashier) cashiers.set(o.cashier.id, o.cashier.name)
      if (o.waiter) waiters.set(o.waiter.id, o.waiter.name)
    }
    const list = (m: Map<string, string>) =>
      [...m].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
    const staff: StaffOptions = { cashiers: list(cashiers), waiters: list(waiters) }
    return HttpResponse.json(staff)
  }),

  http.get(api('/ops/customers/lookup'), async ({ request }) => {
    await simulate()
    requireAny(request, ['pos.view', 'customers.view'])
    const phone = (new URL(request.url).searchParams.get('phone') ?? '').replace(/\s/g, '')
    if (!PHONE.test(phone))
      throw fail(422, 'VALIDATION_ERROR', 'Enter a UAE mobile number.', {
        phone: 'validation.uaeMobile',
      })
    const customer = db.shop.customers.find((c) => c.phone === phone)
    const history = db.orders.filter((o) => o.customer?.phone === phone)
    if (!customer && history.length === 0)
      throw fail(404, 'CUSTOMER_NOT_FOUND', 'No customer with this number yet.')
    const lookup: CustomerLookup = {
      id: customer?.id ?? null,
      name: customer?.name || history[0]?.customer?.name || '',
      phone,
      ordersCount: history.length,
      lastOrderAt: history[0]?.createdAt ?? null,
      addresses: customer
        ? (db.shop.addresses[customer.id] ?? []).map((a) => ({
            id: a.id,
            label: a.label,
            zoneId: a.zoneId,
            building: a.building,
            apartment: a.apartment,
            street: a.street,
            landmark: a.landmark,
            lat: a.lat,
            lng: a.lng,
          }))
        : history
            .filter((o) => o.address)
            .slice(0, 2)
            .map((o, i) => ({ id: `${o.id}_${i}`, ...o.address! })),
    }
    return HttpResponse.json(lookup)
  }),

  /* ─── Manager approvals (PIN) ─────────────────────────────────────────── */
  http.post(api('/ops/approvals'), async ({ request }) => {
    await simulate('auth')
    const caller = currentUser(request)
    const body = (await request.json()) as Partial<ApprovalRequest>
    const action = body.action as ApprovalAction
    if (!action || !(action in APPROVAL_PERMISSION))
      throw fail(422, 'VALIDATION_ERROR', 'Unknown action.')
    const candidates = db.users.filter((u) => u.status === 'active' && u.pin && u.pin === body.pin)
    if (candidates.length === 0) throw fail(422, 'INVALID_PIN', 'Incorrect PIN.')
    const approver = candidates.find((u) => permissionsOf(u).includes(APPROVAL_PERMISSION[action]))
    if (!approver) throw fail(403, 'APPROVER_NOT_ALLOWED', 'This PIN cannot approve this action.')
    const record = {
      id: uid('apr'),
      action,
      approver: actorOf(approver),
      expiresAt: new Date(Date.now() + 2 * MIN).toISOString(),
      used: false,
    }
    db.ops.approvals.push(record)
    audit(approver, 'approved', 'pos', { id: record.id, label: action }, [
      { field: 'requestedBy', before: null, after: caller.name },
    ])
    persist()
    return HttpResponse.json({
      id: record.id,
      action,
      approver: record.approver,
      expiresAt: record.expiresAt,
    })
  }),

  /* ─── Orders: lists ───────────────────────────────────────────────────── */
  http.get(api('/ops/orders/active'), async ({ request }) => {
    await simulate()
    const user = requireAny(request, ['pos.view', 'orders.view', 'tables.view'])
    const branch = branchFor(user, new URL(request.url).searchParams.get('branchId'))
    const since = Date.now() - 24 * 60 * MIN
    const orders = db.orders.filter(
      (o) =>
        o.branchId === branch.id && new Date(o.createdAt).getTime() > since && !isOrderClosed(o),
    )
    return HttpResponse.json(orders.map(orderRow))
  }),

  http.get(api('/ops/delivery'), async ({ request }) => {
    await simulate()
    const user = requireAny(request, ['orders.view'])
    const branch = branchFor(user, new URL(request.url).searchParams.get('branchId'))
    const since = Date.now() - 14 * 60 * MIN
    const orders = db.orders.filter(
      (o) =>
        o.branchId === branch.id &&
        o.fulfilment === 'delivery' &&
        o.status !== 'cancelled' &&
        new Date(o.createdAt).getTime() > since,
    )
    return HttpResponse.json(orders.map(orderRow))
  }),

  http.get(api('/ops/orders'), async ({ request }) => {
    await simulate()
    const user = requireAny(request, ['orders.view'])
    const url = new URL(request.url)
    const branchId = url.searchParams.get('branchId')
    const scope = db.orders.filter((o) =>
      branchId ? o.branchId === branchId : user.branchIds.includes(o.branchId),
    )
    const rows = scope.map(orderRow)
    return HttpResponse.json(
      applyListQuery(rows, url, {
        search: (o) => [
          o.number,
          o.customer?.name,
          o.customer?.phone,
          o.aggregatorRef,
          o.tableNumber != null ? `T${o.tableNumber}` : null,
        ],
        filters: {
          type: { type: 'in', get: (o) => o.type },
          source: { type: 'in', get: (o) => o.source },
          status: { type: 'in', get: (o) => o.status },
          paymentMethod: { type: 'in', get: (o) => o.paymentMethod },
          cashier: { type: 'in', get: (o) => o.cashier?.id },
          waiter: { type: 'in', get: (o) => o.waiter?.id },
          table: { type: 'in', get: (o) => (o.tableNumber != null ? String(o.tableNumber) : null) },
          voids: {
            type: 'in',
            get: (o) => (o.hasVoids || o.status === 'cancelled' ? 'yes' : 'no'),
          },
          createdAt: { type: 'dateRange', get: (o) => o.createdAt },
          total: { type: 'numberRange', get: (o) => o.totals.total },
        },
        sorters: {
          number: (o) => Number(o.number),
          createdAt: (o) => o.createdAt,
          total: (o) => o.totals.total,
          itemsCount: (o) => o.itemsCount,
          table: (o) => o.tableNumber,
        },
        defaultSort: [{ id: 'createdAt', desc: true }],
      }),
    )
  }),

  http.get(api('/ops/orders/:id'), async ({ params, request }) => {
    await simulate()
    requireAny(request, ['orders.view', 'pos.view', 'tables.view', 'kds.view'])
    return HttpResponse.json(orderRow(findOrder(String(params.id))))
  }),

  /* ─── Orders: create & edit ───────────────────────────────────────────── */
  http.post(api('/ops/orders'), async ({ request }) => {
    await simulate('write')
    const user = requireAny(request, ['pos.create', 'orders.create'])
    const body = (await request.json()) as CreateOrderRequest
    const replay = body.clientId ? db.orders.find((o) => o.id === body.clientId) : undefined
    if (replay) return HttpResponse.json(orderRow(replay))

    const branch = branchFor(user, body.branchId)
    if (!POS_ORDER_TYPES.includes(body.type) || !ORDER_SOURCES.includes(body.source))
      throw fail(422, 'VALIDATION_ERROR', 'Choose the order type.')
    if (!body.items?.length) throw fail(422, 'EMPTY_ORDER', 'Add at least one item.')

    const fieldErrors: Record<string, string> = {}
    const table = body.type === 'dine_in' && body.tableId ? findTableById(body.tableId) : null
    if (body.type === 'dine_in' && !table) fieldErrors.tableId = 'validation.tableRequired'
    if (table && table.branchId !== branch.id)
      throw fail(422, 'TABLE_NOT_FOUND', 'Table not found.')
    if (table) {
      const open = openTableOrder(table)
      // Offline replays join the table anyway: the guests are already eating
      if (open && !body.offline)
        throw fail(409, 'TABLE_HAS_ORDER', 'This table already has an open order.', undefined, {
          orderId: open.id,
        })
    }
    if (body.type === 'aggregator' && !body.aggregatorRef?.trim())
      fieldErrors.aggregatorRef = 'validation.required'
    if (body.type === 'delivery') {
      if (!body.customer || !PHONE.test(body.customer.phone))
        fieldErrors.phone = 'validation.uaeMobile'
      if (!body.customer?.name || body.customer.name.trim().length < 2)
        fieldErrors.name = 'validation.minChars2'
      if (!body.address?.zoneId) fieldErrors.zoneId = 'validation.zoneRequired'
      if (!body.address?.building?.trim()) fieldErrors.building = 'validation.required'
    }
    if (Object.keys(fieldErrors).length)
      throw fail(422, 'VALIDATION_ERROR', 'Check the order details.', fieldErrors)

    const approvedBy = checkDiscount(
      request,
      [body.discount, ...body.items.map((i) => i.discount)],
      body.approvalId,
    )
    const now = body.createdAt ? new Date(body.createdAt) : new Date()
    const nowIso = now.toISOString()
    const actor = actorOf(user)
    const fulfilment = fulfilmentFor(body.type, body.address ? 'delivery' : 'pickup')
    const round = body.send ? 1 : 0
    const { items, problems } = buildItems(db.menu.items, body.items, fulfilment, now, {
      round,
      sentAt: body.send ? nowIso : null,
      actor,
      checkAvailability: !body.offline,
    })
    if (problems.length) throw unavailable(problems)
    items.forEach((item, k) => (item.id = `${body.clientId || uid('oi')}_${k}`))

    const zone = body.address ? db.shop.zones.find((z) => z.id === body.address!.zoneId) : undefined
    const driver = body.driverId ? db.ops.drivers.find((d) => d.id === body.driverId) : undefined
    const isWaiter = !can(user, 'pos.pay')
    const shift = openShiftOf(user.id)
    const order = blankOrder({
      id: body.clientId || uid('ord'),
      number: nextOrderNumber(),
      branchId: branch.id,
      type: body.type,
      source: body.source,
      fulfilment,
      createdAt: nowIso,
      aggregatorRef: body.aggregatorRef?.trim() || null,
      guests: Math.max(1, Math.min(40, Math.floor(body.guests || 1))),
      customer:
        body.customer?.phone || body.customer?.name
          ? { id: body.customer.id, name: body.customer.name.trim(), phone: body.customer.phone }
          : null,
      address: body.address ?? null,
      waiter: body.type === 'dine_in' && (isWaiter || body.source === 'waiter') ? actor : null,
      cashier: isWaiter ? null : actor,
      shiftId: shift?.id ?? null,
      notes: (body.notes ?? '').trim().slice(0, 200),
      items,
      discount: cleanDiscount(body.discount, approvedBy),
      deliveryFee: fulfilment === 'delivery' && body.type !== 'aggregator' ? (zone?.fee ?? 0) : 0,
      delivery:
        fulfilment === 'delivery'
          ? {
              status: driver ? 'assigned' : 'pending',
              driverId: driver?.id ?? null,
              driverName: driver?.name ?? null,
              assignedAt: driver ? nowIso : null,
              outAt: null,
              deliveredAt: null,
            }
          : null,
      heldAt: body.send ? null : nowIso,
      sentAt: body.send ? nowIso : null,
      offline: Boolean(body.offline),
    })
    recalc(order, now)
    if (table) seatOrder(table, order, now)
    insertOrder(order)
    emit('created', { order, actor, data: { type: order.type, source: order.source } })
    if (body.send)
      emit('sent', {
        order,
        actor,
        data: {
          round: 1,
          items: items.map((i) => `${i.quantity}× ${i.nameEn}`),
          stations: [...new Set(items.map((i) => i.station))],
        },
      })
    else emit('held', { order, actor })
    if (order.discount)
      audit(user, 'discounted', 'pos', label(order), [
        {
          field: 'discount',
          before: null,
          after: `${order.discount.value}${order.discount.type === 'percent' ? '%' : ' AED'}`,
        },
        { field: 'reason', before: null, after: order.discount.reason },
        { field: 'approvedBy', before: null, after: approvedBy?.name ?? null },
      ])
    persist()
    return HttpResponse.json(orderRow(order), { status: 201 })
  }),

  http.patch(api('/ops/orders/:id'), async ({ params, request }) => {
    await simulate('write')
    requireAny(request, ['pos.create', 'orders.edit'])
    const order = findOrder(String(params.id))
    assertOpen(order)
    const body = (await request.json()) as Partial<
      Pick<Order, 'guests' | 'notes' | 'customer' | 'address' | 'aggregatorRef'>
    >
    if (body.guests != null) order.guests = Math.max(1, Math.min(40, Math.floor(body.guests)))
    if (body.notes != null) order.notes = body.notes.trim().slice(0, 200)
    if (body.customer !== undefined) order.customer = body.customer
    if (body.address !== undefined) order.address = body.address
    if (body.aggregatorRef !== undefined) order.aggregatorRef = body.aggregatorRef
    touch(order)
    recalc(order)
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/items'), async ({ params, request }) => {
    await simulate('write')
    const user = requireAny(request, ['pos.create', 'orders.edit'])
    const order = findOrder(String(params.id))
    const body = (await request.json()) as {
      batchId?: string
      items: NewItem[]
      send: boolean
      approvalId?: string | null
    }
    if (body.batchId && order.items.some((i) => i.id.startsWith(`${body.batchId}_`)))
      return HttpResponse.json(orderRow(order))
    assertOpen(order)
    if (!body.items?.length) throw fail(422, 'EMPTY_ORDER', 'Add at least one item.')
    checkDiscount(
      request,
      body.items.map((i) => i.discount),
      body.approvalId,
    )
    const actor = actorOf(user)
    const { items, problems } = buildItems(
      db.menu.items,
      body.items,
      order.fulfilment,
      new Date(),
      {
        round: 0,
        sentAt: null,
        actor,
      },
    )
    if (problems.length) throw unavailable(problems)
    const batch = body.batchId || uid('b')
    items.forEach((item, k) => (item.id = `${batch}_${k}`))
    order.items.push(...items)
    touch(order)
    emit('itemsAdded', {
      order,
      actor,
      data: { items: items.map((i) => `${i.quantity}× ${i.nameEn}`) },
    })
    if (body.send) sendUnsent(order, actor)
    recalc(order)
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/send'), async ({ params, request }) => {
    await simulate('write')
    const user = requireAny(request, ['pos.create', 'orders.edit'])
    const order = findOrder(String(params.id))
    if (order.status === 'cancelled') throw fail(409, 'ORDER_CLOSED', 'This order is cancelled.')
    touch(order)
    const round = sendUnsent(order, actorOf(user))
    if (!round) throw fail(409, 'NOTHING_TO_SEND', 'Everything is already in the kitchen.')
    recalc(order)
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/hold'), async ({ params, request }) => {
    await simulate('write')
    const user = requireAny(request, ['pos.create'])
    const order = findOrder(String(params.id))
    assertOpen(order)
    order.heldAt = new Date().toISOString()
    touch(order)
    emit('held', { order, actor: actorOf(user) })
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/resume'), async ({ params, request }) => {
    await simulate('write')
    requireAny(request, ['pos.create'])
    const order = findOrder(String(params.id))
    order.heldAt = null
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/discount'), async ({ params, request }) => {
    await simulate('write')
    const user = requireAny(request, ['pos.create', 'orders.edit'])
    const order = findOrder(String(params.id))
    assertOpen(order)
    const body = (await request.json()) as { discount: Discount | null; approvalId?: string | null }
    const approvedBy = checkDiscount(request, body.discount, body.approvalId)
    const before = order.discount
    order.discount = cleanDiscount(body.discount, approvedBy)
    touch(order)
    recalc(order)
    audit(user, 'discounted', 'pos', label(order), [
      {
        field: 'discount',
        before: before ? `${before.value}${before.type === 'percent' ? '%' : ' AED'}` : null,
        after: order.discount
          ? `${order.discount.value}${order.discount.type === 'percent' ? '%' : ' AED'}`
          : null,
      },
      { field: 'reason', before: null, after: order.discount?.reason ?? null },
      { field: 'approvedBy', before: null, after: approvedBy?.name ?? null },
    ])
    emit('discounted', { order, actor: actorOf(user), data: { discount: order.discount } })
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/items/:itemId/discount'), async ({ params, request }) => {
    await simulate('write')
    const user = requireAny(request, ['pos.create', 'orders.edit'])
    const order = findOrder(String(params.id))
    assertOpen(order)
    const item = findItem(order, String(params.itemId))
    const body = (await request.json()) as { discount: Discount | null; approvalId?: string | null }
    const approvedBy = checkDiscount(request, body.discount, body.approvalId)
    item.discount = cleanDiscount(body.discount, approvedBy)
    touch(order)
    recalc(order)
    if (item.discount)
      audit(user, 'discounted', 'pos', label(order), [
        { field: 'item', before: null, after: item.nameEn },
        {
          field: 'discount',
          before: null,
          after: `${item.discount.value}${item.discount.type === 'percent' ? '%' : ' AED'}`,
        },
        { field: 'approvedBy', before: null, after: approvedBy?.name ?? null },
      ])
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.patch(api('/ops/orders/:id/items/:itemId'), async ({ params, request }) => {
    await simulate('write')
    requireAny(request, ['pos.create', 'orders.edit'])
    const order = findOrder(String(params.id))
    assertOpen(order)
    const item = findItem(order, String(params.itemId))
    const body = (await request.json()) as Partial<
      Pick<OrderItem, 'quantity' | 'note' | 'allergy' | 'seat' | 'course'>
    >
    if (item.round > 0 && (body.quantity != null || body.note != null || body.allergy != null))
      throw fail(409, 'ITEM_SENT', 'This item is already in the kitchen. Void it instead.')
    if (body.quantity != null) item.quantity = Math.max(1, Math.min(99, Math.floor(body.quantity)))
    if (body.note != null) item.note = body.note.trim().slice(0, 140)
    if (body.allergy != null) item.allergy = body.allergy
    if (body.seat !== undefined) item.seat = body.seat
    if (body.course !== undefined) item.course = body.course
    touch(order)
    recalc(order)
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.delete(api('/ops/orders/:id/items/:itemId'), async ({ params, request }) => {
    await simulate('write')
    requireAny(request, ['pos.create', 'orders.edit'])
    const order = findOrder(String(params.id))
    assertOpen(order)
    const item = findItem(order, String(params.itemId))
    if (item.round > 0)
      throw fail(409, 'ITEM_SENT', 'This item is already in the kitchen. Void it instead.')
    order.items = order.items.filter((i) => i.id !== item.id)
    touch(order)
    recalc(order)
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/items/:itemId/void'), async ({ params, request }) => {
    await simulate('write')
    const order = findOrder(String(params.id))
    assertOpen(order)
    const item = findItem(order, String(params.itemId))
    if (item.round === 0)
      throw fail(409, 'ITEM_NOT_SENT', 'Remove the item instead — it was not sent.')
    if (item.kitchenStatus === 'voided')
      throw fail(409, 'ALREADY_VOIDED', 'This item is already voided.')
    const body = (await request.json()) as VoidItemRequest
    if (!body.reason?.trim())
      throw fail(422, 'VALIDATION_ERROR', 'Choose a reason.', { reason: 'validation.required' })
    const { user, approver } = authorize(request, 'voidItem', body.approvalId, {
      alwaysApprove: true,
    })
    const qty = Math.max(1, Math.min(item.quantity, Math.floor(body.quantity || item.quantity)))
    const now = new Date().toISOString()
    let voided = item
    if (qty < item.quantity) {
      item.quantity -= qty
      voided = {
        ...structuredClone(item),
        id: `${item.id}_v${Date.now().toString(36)}`,
        quantity: qty,
      }
      order.items.splice(order.items.indexOf(item) + 1, 0, voided)
    }
    voided.kitchenStatus = 'voided'
    voided.voidReason = body.reason.trim().slice(0, 80)
    voided.voidedBy = approver
    voided.voidedAt = now
    touch(order)
    recalc(order)
    audit(user, 'voided', 'pos', label(order), [
      { field: 'item', before: `${qty}× ${voided.nameEn}`, after: null },
      { field: 'amount', before: toAed(toFils(voided.unitPrice) * qty), after: 0 },
      { field: 'reason', before: null, after: voided.voidReason },
      { field: 'approvedBy', before: null, after: approver?.name ?? null },
    ])
    emit('itemVoided', {
      order,
      actor: actorOf(user),
      data: {
        items: [`${qty}× ${voided.nameEn}`],
        station: voided.station,
        reason: voided.voidReason,
      },
    })
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/items/:itemId/status'), async ({ params, request }) => {
    await simulate('write')
    const user = requireAny(request, ['kds.edit', 'orders.edit', 'tables.edit'])
    const order = findOrder(String(params.id))
    const item = findItem(order, String(params.itemId))
    const { status } = (await request.json()) as { status: KitchenStatus }
    if (!KITCHEN_STATUSES.includes(status) || status === 'voided')
      throw fail(422, 'VALIDATION_ERROR', 'Unknown status.')
    if (item.kitchenStatus === 'voided') throw fail(409, 'ALREADY_VOIDED', 'This item was voided.')
    setKitchenStatus(item, status, new Date().toISOString())
    touch(order)
    recalc(order)
    emit('itemStatus', {
      order,
      actor: actorOf(user),
      data: { status, items: [item.nameEn], station: item.station },
    })
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/cancel'), async ({ params, request }) => {
    await simulate('write')
    const order = findOrder(String(params.id))
    assertOpen(order)
    const body = (await request.json()) as { reason?: string; approvalId?: string | null }
    if (order.payments.length) throw fail(409, 'ORDER_HAS_PAYMENTS', 'Refund the payments first.')
    const sent = order.items.some((i) => i.round > 0 && i.kitchenStatus !== 'voided')
    const { user, approver } = sent
      ? authorize(request, 'cancelOrder', body.approvalId, { alwaysApprove: true })
      : { user: requireAny(request, ['pos.create']), approver: null }
    const now = new Date().toISOString()
    for (const item of order.items) {
      if (item.kitchenStatus === 'served' || item.kitchenStatus === 'voided') continue
      if (item.round > 0) {
        item.kitchenStatus = 'voided'
        item.voidReason = 'orderCancelled'
        item.voidedBy = approver ?? actorOf(user)
        item.voidedAt = now
      }
    }
    order.status = 'cancelled'
    order.cancelReason = (body.reason ?? 'other').slice(0, 80)
    order.cancelledAt = now
    order.heldAt = null
    touch(order)
    recalc(order)
    if (sent || order.totals.subtotal > 0)
      audit(user, 'cancelled', 'pos', label(order), [
        { field: 'status', before: 'open', after: 'cancelled' },
        { field: 'reason', before: null, after: order.cancelReason },
        { field: 'approvedBy', before: null, after: approver?.name ?? null },
      ])
    emit('cancelled', { order, actor: actorOf(user), data: { reason: order.cancelReason } })
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  /* ─── Payments & refunds ──────────────────────────────────────────────── */
  http.post(api('/ops/orders/:id/payments'), async ({ params, request }) => {
    await simulate('write')
    const user = requireAny(request, ['pos.pay'])
    const order = findOrder(String(params.id))
    const body = (await request.json()) as PayRequest
    if (body.clientId && order.payments.some((p) => p.id.startsWith(`${body.clientId}_`)))
      return HttpResponse.json(orderRow(order))
    assertOpen(order)
    if (!body.tenders?.length) throw fail(422, 'VALIDATION_ERROR', 'Add a payment.')
    const shift = openShiftOf(user.id)
    if (!shift && body.tenders.some((t) => t.method === 'cash'))
      throw fail(409, 'SHIFT_REQUIRED', 'Open your shift before taking cash.')

    const now = body.createdAt ? new Date(body.createdAt) : new Date()
    const actor = actorOf(user)
    touch(order)
    // Paying finalizes the bill: anything not sent yet goes to the kitchen now
    sendUnsent(order, actor, now)
    recalc(order, now)

    const total = body.tenders.reduce((s, t) => s + toFils(t.amount), 0)
    if (total <= 0) throw fail(422, 'VALIDATION_ERROR', 'Enter an amount.')
    if (total > toFils(order.totals.due) + 1)
      throw fail(422, 'OVERPAYMENT', 'That is more than the amount due.', undefined, {
        due: order.totals.due,
      })
    body.tenders.forEach((t, k) => {
      if (t.method === 'cash' && toFils(t.tendered) < toFils(t.amount))
        throw fail(422, 'CASH_SHORT', 'The cash given does not cover the amount.')
      for (const pick of t.items ?? []) {
        const item = order.items.find((i) => i.id === pick.itemId)
        if (item) item.paidQuantity = Math.min(item.quantity, item.paidQuantity + pick.quantity)
      }
      order.payments.push({
        id: `${body.clientId || uid('pay')}_${k}`,
        method: t.method,
        amount: toAed(toFils(t.amount)),
        tip: Math.max(0, toAed(toFils(t.tip || 0))),
        tendered: t.method === 'cash' ? toAed(toFils(t.tendered)) : toAed(toFils(t.amount)),
        changeGiven:
          t.method === 'cash' ? toAed(Math.max(0, toFils(t.tendered) - toFils(t.amount))) : 0,
        cardLast4:
          t.method === 'card'
            ? (t.cardLast4 ?? String(1000 + Math.floor(Math.random() * 9000)))
            : null,
        reference:
          t.method === 'card'
            ? `AUTH-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
            : null,
        splitLabel: t.splitLabel,
        items: t.items,
        createdAt: now.toISOString(),
        by: actor,
        shiftId: shift?.id ?? null,
        offline: Boolean(body.offline),
      })
    })
    order.cashier ??= actor
    order.shiftId ??= shift?.id ?? null
    recalc(order, now)
    emit('paid', {
      order,
      actor,
      data: {
        amount: toAed(total),
        methods: body.tenders.map((t) => t.method),
        settled: order.status === 'paid',
      },
    })
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/refunds'), async ({ params, request }) => {
    await simulate('write')
    const order = findOrder(String(params.id))
    const body = (await request.json()) as RefundRequest
    if (order.payments.length === 0)
      throw fail(409, 'NOT_PAID', 'This order has no payments to refund.')
    if (!body.reason?.trim())
      throw fail(422, 'VALIDATION_ERROR', 'Choose a reason.', { reason: 'validation.required' })
    const { user, approver } = authorize(request, 'refund', body.approvalId, {
      alwaysApprove: true,
    })
    const shift = openShiftOf(user.id)
    if (body.method === 'cash' && !shift)
      throw fail(409, 'SHIFT_REQUIRED', 'Open your shift before giving cash back.')

    const refundable = toFils(order.totals.paid) - toFils(order.totals.refunded)
    let amountFils: number
    let lines: { itemId: string; quantity: number; amount: number }[] | null = null
    if (body.items?.length) {
      const active = order.items.filter((i) => i.kitchenStatus !== 'voided')
      const weights = active.map((i) => toFils(lineNet(i)))
      const totalWeight = weights.reduce((s, w) => s + w, 0) || 1
      lines = body.items.map((pick) => {
        const item = active.find((i) => i.id === pick.itemId)
        if (!item) throw fail(422, 'VALIDATION_ERROR', 'Unknown item.')
        const already = order.refunds
          .flatMap((r) => r.items ?? [])
          .filter((x) => x.itemId === item.id)
          .reduce((n, x) => n + x.quantity, 0)
        const qty = Math.min(pick.quantity, item.quantity - already)
        if (qty <= 0) throw fail(422, 'ALREADY_REFUNDED', 'This item was already refunded.')
        const share = Math.round(
          (toFils(lineNet(item, qty)) * toFils(order.totals.total)) / totalWeight,
        )
        return { itemId: item.id, quantity: qty, amount: toAed(share) }
      })
      amountFils = lines.reduce((s, l) => s + toFils(l.amount), 0)
    } else {
      amountFils = refundable
    }
    amountFils = Math.min(amountFils, refundable)
    if (amountFils <= 0) throw fail(422, 'NOTHING_TO_REFUND', 'Nothing left to refund.')

    order.refunds.push({
      id: uid('rfd'),
      amount: toAed(amountFils),
      method: body.method,
      items: lines,
      reason: body.reason.trim().slice(0, 80),
      approvedBy: approver!,
      by: actorOf(user),
      createdAt: new Date().toISOString(),
      shiftId: shift?.id ?? null,
    })
    touch(order)
    recalc(order)
    audit(user, 'refunded', 'orders', label(order), [
      { field: 'refundAmount', before: 0, after: toAed(amountFils) },
      { field: 'refundMethod', before: null, after: body.method },
      { field: 'reason', before: null, after: body.reason },
      { field: 'approvedBy', before: null, after: approver?.name ?? null },
    ])
    emit('refunded', { order, actor: actorOf(user), data: { amount: toAed(amountFils) } })
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  /* ─── Delivery ────────────────────────────────────────────────────────── */
  http.post(api('/ops/orders/:id/driver'), async ({ params, request }) => {
    await simulate('write')
    const user = requireAny(request, ['orders.edit'])
    const order = findOrder(String(params.id))
    if (!order.delivery) throw fail(409, 'NOT_DELIVERY', 'This is not a delivery order.')
    const { driverId } = (await request.json()) as { driverId: string | null }
    const driver = driverId ? db.ops.drivers.find((d) => d.id === driverId) : null
    if (driverId && !driver) throw fail(404, 'DRIVER_NOT_FOUND', 'Driver not found.')
    order.delivery = {
      ...order.delivery,
      driverId: driver?.id ?? null,
      driverName: driver?.name ?? null,
      assignedAt: driver ? new Date().toISOString() : null,
      status:
        order.delivery.status === 'pending' || order.delivery.status === 'assigned'
          ? driver
            ? 'assigned'
            : 'pending'
          : order.delivery.status,
    }
    touch(order)
    emit('driverAssigned', { order, actor: actorOf(user), data: { driver: driver?.name ?? null } })
    persist()
    return HttpResponse.json(orderRow(order))
  }),

  http.post(api('/ops/orders/:id/delivery'), async ({ params, request }) => {
    await simulate('write')
    const user = requireAny(request, ['orders.edit'])
    const order = findOrder(String(params.id))
    if (!order.delivery || order.status === 'cancelled')
      throw fail(409, 'NOT_DELIVERY', 'This is not an active delivery order.')
    const { stage, driverId } = (await request.json()) as {
      stage: 'new' | 'preparing' | 'ready' | 'out' | 'delivered'
      driverId?: string | null
    }
    if (order.delivery.status === 'delivered')
      throw fail(409, 'ALREADY_DELIVERED', 'This order was already delivered.')
    const now = new Date()
    const iso = now.toISOString()
    const actor = actorOf(user)
    touch(order)
    sendUnsent(order, actor, now)
    const live = order.items.filter((i) => i.kitchenStatus !== 'voided')
    const kitchen = (status: KitchenStatus) => live.forEach((i) => setKitchenStatus(i, status, iso))

    if (stage === 'new' || stage === 'preparing' || stage === 'ready') {
      kitchen(stage === 'new' ? 'new' : stage)
      if (order.delivery.status === 'out')
        order.delivery = {
          ...order.delivery,
          status: order.delivery.driverId ? 'assigned' : 'pending',
          outAt: null,
        }
      emit('itemStatus', {
        order,
        actor,
        data: { status: stage === 'new' ? 'new' : stage, items: live.map((i) => i.nameEn) },
      })
    }
    if (stage === 'out') {
      const driver = driverId
        ? db.ops.drivers.find((d) => d.id === driverId)
        : order.delivery.driverId
          ? db.ops.drivers.find((d) => d.id === order.delivery!.driverId)
          : undefined
      if (!driver && order.type !== 'aggregator')
        throw fail(422, 'DRIVER_REQUIRED', 'Assign a driver first.')
      kitchen('served')
      order.delivery = {
        ...order.delivery,
        status: 'out',
        driverId: driver?.id ?? null,
        driverName: driver?.name ?? null,
        assignedAt: order.delivery.assignedAt ?? iso,
        outAt: iso,
      }
      emit('outForDelivery', { order, actor, data: { driver: driver?.name ?? order.source } })
    }
    if (stage === 'delivered') {
      kitchen('served')
      order.delivery = {
        ...order.delivery,
        status: 'delivered',
        outAt: order.delivery.outAt ?? iso,
        deliveredAt: iso,
      }
      recalc(order, now)
      if (order.totals.due > 0) {
        const shift = openShiftOf(user.id)
        order.payments.push({
          id: uid('pay'),
          method: order.customerPayment === 'card' ? 'card' : 'cash',
          amount: order.totals.due,
          tip: 0,
          tendered: order.totals.due,
          changeGiven: 0,
          cardLast4: null,
          reference: null,
          splitLabel: null,
          items: null,
          createdAt: iso,
          by: order.delivery.driverName
            ? { id: order.delivery.driverId!, name: order.delivery.driverName }
            : actor,
          shiftId: shift?.id ?? null,
          offline: false,
        })
      }
      emit('delivered', { order, actor })
    }
    recalc(order, now)
    persist()
    return HttpResponse.json(orderRow(order))
  }),
]
