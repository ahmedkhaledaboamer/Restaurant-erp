/** Floor plan, table actions (move, merge, split, clean) and the waiter inbox. */
import { http, HttpResponse } from 'msw'
import { isOrderClosed, type Order } from '@/features/orders/schemas/order.schema'
import {
  type FloorLayout,
  floorLayoutSchema,
  type MergeTablesRequest,
  type MoveOrderRequest,
  type SplitTableRequest,
} from '@/features/tables/schemas/table.schema'
import { db, persist } from '../db'
import { blankOrder } from '../ops/builders'
import {
  actorOf,
  branchFor,
  emit,
  findOrder,
  findTableById,
  nextOrderNumber,
  openTableOrder,
  recalc,
  releaseTableIfDone,
  seatOrder,
  tableOrders,
  touch,
} from '../ops/core'
import { floorView, waiterInbox } from '../ops/views'
import { tableToken } from '../seed/storefront'
import { audit, fail, requirePermission, simulate, uid } from '../utils'

const api = (path: string) => `*/api${path}`

const busy = (tableId: string) => {
  const table = db.shop.tables.find((t) => t.id === tableId)
  return table ? tableOrders(table).some((o) => !isOrderClosed(o)) : false
}

export const opsFloorHandlers = [
  http.get(api('/ops/floor'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, ['tables.view', 'pos.view'])
    const branch = branchFor(user, new URL(request.url).searchParams.get('branchId'))
    return HttpResponse.json(floorView(branch.id))
  }),

  http.put(api('/ops/floor'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['tables.create'])
    const parsed = floorLayoutSchema.safeParse(await request.json())
    if (!parsed.success) throw fail(422, 'VALIDATION_ERROR', 'Check the floor plan.')
    const layout: FloorLayout = parsed.data
    const branch = branchFor(user, layout.branchId)

    const numbers = layout.tables.map((t) => t.number)
    if (new Set(numbers).size !== numbers.length)
      throw fail(422, 'DUPLICATE_TABLE_NUMBER', 'Two tables have the same number.')
    const areaIds = new Set(layout.areas.map((a) => a.id))
    if (layout.tables.some((t) => !areaIds.has(t.areaId)))
      throw fail(422, 'VALIDATION_ERROR', 'Every table needs an area.')

    const current = db.shop.tables.filter((t) => t.branchId === branch.id)
    const kept = new Set(layout.tables.map((t) => t.id))
    const removed = current.filter((t) => !kept.has(t.id))
    const inUse = removed.find((t) => busy(t.id))
    if (inUse)
      throw fail(409, 'TABLE_IN_USE', 'A table with an open order cannot be removed.', undefined, {
        number: inUse.number,
      })

    db.ops.areas = [
      ...db.ops.areas.filter((a) => a.branchId !== branch.id),
      ...layout.areas.map((a) => ({ ...a, branchId: branch.id })),
    ]
    db.shop.tables = db.shop.tables.filter((t) => t.branchId !== branch.id || kept.has(t.id))
    for (const t of layout.tables) {
      const existing = db.shop.tables.find((x) => x.id === t.id)
      if (existing) {
        if (existing.number !== t.number) existing.token = tableToken(branch.code, t.number)
        Object.assign(existing, t)
      } else {
        db.shop.tables.push({
          ...t,
          id: t.id.startsWith('tbl_') ? t.id : uid('tbl'),
          branchId: branch.id,
          token: tableToken(branch.code, t.number),
          session: null,
          lastRequests: {},
          needsCleaning: false,
          reservation: null,
        })
      }
    }
    audit(user, 'updated', 'tables', { id: `floor_${branch.id}`, label: 'Floor plan' }, [
      { field: 'tables', before: current.length, after: layout.tables.length },
      { field: 'areas', before: null, after: layout.areas.map((a) => a.nameEn) },
    ])
    persist()
    return HttpResponse.json(floorView(branch.id))
  }),

  /* ─── Table actions ───────────────────────────────────────────────────── */
  http.post(api('/ops/tables/:id/clean'), async ({ params, request }) => {
    await simulate('write')
    const user = requirePermission(request, ['tables.view'])
    const table = findTableById(String(params.id))
    table.needsCleaning = false
    emit('tableCleaned', { table, actor: actorOf(user) })
    persist()
    return HttpResponse.json(floorView(table.branchId))
  }),

  http.post(api('/ops/tables/:id/bill-request'), async ({ params, request }) => {
    await simulate('write')
    const user = requirePermission(request, ['tables.view', 'pos.view'])
    const table = findTableById(String(params.id))
    if (!table.session) throw fail(409, 'TABLE_EMPTY', 'There is no open bill on this table.')
    table.session.billRequestedAt = new Date().toISOString()
    emit('tableCall', { table, actor: actorOf(user), data: { type: 'bill', byStaff: true } })
    persist()
    return HttpResponse.json(floorView(table.branchId))
  }),

  http.post(api('/ops/orders/:id/move'), async ({ params, request }) => {
    await simulate('write')
    const user = requirePermission(request, ['tables.transfer'])
    const order = findOrder(String(params.id))
    if (isOrderClosed(order)) throw fail(409, 'ORDER_CLOSED', 'This order is closed.')
    const { toTableId } = (await request.json()) as MoveOrderRequest
    const target = findTableById(toTableId)
    if (target.branchId !== order.branchId) throw fail(422, 'TABLE_NOT_FOUND', 'Table not found.')
    if (openTableOrder(target))
      throw fail(409, 'TABLE_OCCUPIED', 'That table is taken. Merge the tables instead.')
    const source = order.tableId ? db.shop.tables.find((t) => t.id === order.tableId) : undefined
    const from = source?.number ?? null
    if (source?.session) {
      source.session.orderIds = source.session.orderIds.filter((id) => id !== order.id)
      const billRequestedAt = source.session.billRequestedAt
      if (source.session.orderIds.length === 0) source.session = null
      seatOrder(target, order)
      if (target.session) target.session.billRequestedAt = billRequestedAt
      if (source) source.needsCleaning = true
    } else {
      seatOrder(target, order)
    }
    if (order.type !== 'dine_in') {
      order.type = 'dine_in'
      order.fulfilment = 'dineIn'
    }
    touch(order)
    recalc(order)
    audit(user, 'updated', 'tables', { id: order.id, label: `Order #${order.number}` }, [
      { field: 'table', before: from != null ? `T${from}` : null, after: `T${target.number}` },
    ])
    emit('moved', { order, actor: actorOf(user), data: { from, to: target.number } })
    persist()
    return HttpResponse.json(floorView(order.branchId))
  }),

  http.post(api('/ops/tables/:id/merge'), async ({ params, request }) => {
    await simulate('write')
    const user = requirePermission(request, ['tables.transfer'])
    const target = findTableById(String(params.id))
    const { tableIds } = (await request.json()) as MergeTablesRequest
    if (!tableIds?.length) throw fail(422, 'VALIDATION_ERROR', 'Choose the tables to merge.')
    const into = openTableOrder(target)
    if (!into) throw fail(409, 'TABLE_EMPTY', 'Open an order on this table first.')
    const merged: number[] = []
    for (const id of tableIds) {
      if (id === target.id) continue
      const table = findTableById(id)
      const order = openTableOrder(table)
      if (order) {
        if (order.payments.length)
          throw fail(
            409,
            'MERGE_PAID_ORDER',
            'A table with payments cannot be merged.',
            undefined,
            {
              number: table.number,
            },
          )
        const offset = Math.max(0, ...into.items.map((i) => i.round))
        for (const item of order.items)
          into.items.push({ ...item, round: item.round > 0 ? item.round + offset : 0 })
        into.guests += order.guests
        db.orders = db.orders.filter((o) => o.id !== order.id)
      }
      table.session = null
      table.needsCleaning = false
      target.session!.mergedTableIds = [...new Set([...target.session!.mergedTableIds, table.id])]
      merged.push(table.number)
    }
    touch(into)
    recalc(into)
    audit(user, 'updated', 'tables', { id: into.id, label: `Order #${into.number}` }, [
      { field: 'mergedTables', before: null, after: merged.map((n) => `T${n}`) },
    ])
    emit('merged', { order: into, actor: actorOf(user), data: { tables: merged } })
    persist()
    return HttpResponse.json(floorView(target.branchId))
  }),

  http.post(api('/ops/tables/:id/split'), async ({ params, request }) => {
    await simulate('write')
    const user = requirePermission(request, ['tables.transfer'])
    const source = findTableById(String(params.id))
    const body = (await request.json()) as SplitTableRequest
    const order = findOrder(body.orderId)
    if (isOrderClosed(order)) throw fail(409, 'ORDER_CLOSED', 'This order is closed.')
    const target = findTableById(body.toTableId)
    if (target.id === source.id) throw fail(422, 'VALIDATION_ERROR', 'Choose another table.')
    if (!body.items?.length) throw fail(422, 'VALIDATION_ERROR', 'Choose the items to move.')
    const now = new Date()

    let dest: Order | null = openTableOrder(target)
    if (!dest) {
      dest = blankOrder({
        id: uid('ord'),
        number: nextOrderNumber(),
        branchId: order.branchId,
        type: 'dine_in',
        source: order.source,
        fulfilment: 'dineIn',
        createdAt: now.toISOString(),
        guests: 1,
        waiter: order.waiter,
        cashier: order.cashier,
        shiftId: order.shiftId,
        sentAt: order.sentAt,
      })
      seatOrder(target, dest, now)
      db.orders.unshift(dest)
      emit('created', { order: dest, actor: actorOf(user), data: { from: order.number } })
    }
    for (const pick of body.items) {
      const item = order.items.find((i) => i.id === pick.itemId && i.kitchenStatus !== 'voided')
      if (!item) continue
      const qty = Math.max(
        1,
        Math.min(item.quantity - item.paidQuantity, Math.floor(pick.quantity)),
      )
      if (qty >= item.quantity) {
        order.items = order.items.filter((i) => i.id !== item.id)
        dest.items.push(item)
      } else {
        item.quantity -= qty
        dest.items.push({
          ...structuredClone(item),
          id: `${item.id}_s${Date.now().toString(36)}`,
          quantity: qty,
        })
      }
    }
    if (order.items.every((i) => i.kitchenStatus === 'voided') && order.payments.length === 0) {
      order.status = 'cancelled'
      order.cancelReason = 'split'
      order.cancelledAt = now.toISOString()
    }
    touch(order)
    touch(dest)
    recalc(order, now)
    recalc(dest, now)
    if (order.tableId) {
      const t = db.shop.tables.find((x) => x.id === order.tableId)
      if (t) releaseTableIfDone(t, now)
    }
    emit('split', {
      order,
      actor: actorOf(user),
      data: { to: target.number, toOrder: dest.number },
    })
    persist()
    return HttpResponse.json(floorView(source.branchId))
  }),

  /* ─── Waiter inbox ────────────────────────────────────────────────────── */
  http.get(api('/ops/waiter/inbox'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, ['tables.view', 'pos.view'])
    const branch = branchFor(user, new URL(request.url).searchParams.get('branchId'))
    return HttpResponse.json(waiterInbox(branch.id))
  }),

  http.post(api('/ops/waiter/calls/:id/done'), async ({ params, request }) => {
    await simulate('write')
    const user = requirePermission(request, ['tables.view', 'pos.view'])
    const call = db.ops.calls.find((c) => c.id === params.id)
    if (!call) throw fail(404, 'NOT_FOUND', 'Request not found.')
    call.doneAt = new Date().toISOString()
    call.doneBy = actorOf(user)
    const table = db.shop.tables.find((t) => t.id === call.tableId)
    if (table)
      emit('tableCall', { table, actor: actorOf(user), data: { type: call.type, done: true } })
    persist()
    return HttpResponse.json(waiterInbox(call.branchId))
  }),

  /** "Order ready to serve" → the waiter took it to the table. */
  http.post(api('/ops/waiter/ready/:orderId/:round/served'), async ({ params, request }) => {
    await simulate('write')
    const user = requirePermission(request, ['tables.view', 'pos.view'])
    const order = findOrder(String(params.orderId))
    const round = Number(params.round)
    const now = new Date().toISOString()
    const served: string[] = []
    for (const item of order.items) {
      if (item.round !== round || item.kitchenStatus !== 'ready') continue
      item.kitchenStatus = 'served'
      item.servedAt = now
      served.push(item.nameEn)
    }
    touch(order)
    recalc(order)
    emit('served', { order, actor: actorOf(user), data: { round, items: served } })
    persist()
    return HttpResponse.json(waiterInbox(order.branchId))
  }),
]
