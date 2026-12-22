/** Kitchen display: tickets per station, bump, recall (undo) and expo "served". */
import { http, HttpResponse } from 'msw'
import {
  KDS_STATIONS,
  KDS_VIEWS,
  type KdsStation,
  type KdsView,
} from '@/features/kds/schemas/kds.schema'
import { db, persist } from '../db'
import { tickAutopilot } from '../ops/autopilot'
import { actorOf, branchFor, emit, findOrder, recalc, touch } from '../ops/core'
import { kdsTickets, parseTicketId } from '../ops/views'
import { fail, requirePermission, simulate, uid } from '../utils'

const api = (path: string) => `*/api${path}`

const stationOf = (value: unknown): KdsStation =>
  KDS_STATIONS.includes(value as KdsStation) ? (value as KdsStation) : 'all'

export const opsKdsHandlers = [
  http.get(api('/ops/kds/tickets'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, ['kds.view'])
    const url = new URL(request.url)
    const branch = branchFor(user, url.searchParams.get('branchId'))
    const view = (
      KDS_VIEWS.includes(url.searchParams.get('view') as KdsView)
        ? url.searchParams.get('view')
        : 'kitchen'
    ) as KdsView
    tickAutopilot()
    return HttpResponse.json({
      tickets: kdsTickets(branch.id, stationOf(url.searchParams.get('station')), view),
      serverTime: new Date().toISOString(),
    })
  }),

  http.post(api('/ops/kds/tickets/:id/bump'), async ({ params, request }) => {
    await simulate('write')
    const user = requirePermission(request, ['kds.bump'])
    const { orderId, round } = parseTicketId(String(params.id))
    const order = findOrder(orderId)
    const { station: raw } = (await request.json()) as { station?: string }
    const station = stationOf(raw)
    const items = order.items.filter(
      (i) =>
        i.round === round &&
        i.kitchenStatus !== 'voided' &&
        (station === 'all' || i.station === station),
    )
    if (items.length === 0) throw fail(404, 'TICKET_NOT_FOUND', 'Ticket not found.')
    const now = new Date().toISOString()
    db.ops.bumps.push({
      id: uid('bmp'),
      ticketId: String(params.id),
      orderId,
      round,
      station,
      at: now,
      by: actorOf(user),
      previous: items.map((i) => ({ itemId: i.id, status: i.kitchenStatus, readyAt: i.readyAt })),
    })
    for (const item of items) {
      if (item.kitchenStatus === 'new' || item.kitchenStatus === 'preparing') {
        item.kitchenStatus = 'ready'
        item.startedAt ??= now
        item.readyAt = now
      }
    }
    // Keep the bump history short
    if (db.ops.bumps.length > 400) db.ops.bumps.splice(0, db.ops.bumps.length - 400)
    touch(order)
    recalc(order)
    emit('bumped', {
      order,
      actor: actorOf(user),
      data: { round, station, items: items.map((i) => i.nameEn) },
    })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /** Undo a bump (also used by the Recall view). */
  http.post(api('/ops/kds/tickets/:id/recall'), async ({ params, request }) => {
    await simulate('write')
    const user = requirePermission(request, ['kds.bump'])
    const { station: raw } = (await request.json()) as { station?: string }
    const station = stationOf(raw)
    const id = String(params.id)
    const bump = db.ops.bumps
      .filter(
        (b) =>
          b.ticketId === id && (b.station === station || b.station === 'all' || station === 'all'),
      )
      .sort((a, b) => b.at.localeCompare(a.at))[0]
    if (!bump) throw fail(404, 'TICKET_NOT_FOUND', 'Nothing to recall.')
    const order = findOrder(bump.orderId)
    for (const prev of bump.previous) {
      const item = order.items.find((i) => i.id === prev.itemId)
      if (!item || item.kitchenStatus !== 'ready') continue
      item.kitchenStatus = prev.status
      item.readyAt = prev.readyAt
    }
    db.ops.bumps = db.ops.bumps.filter((b) => b.id !== bump.id)
    touch(order)
    recalc(order)
    emit('recalled', {
      order,
      actor: actorOf(user),
      data: { round: bump.round, station: bump.station },
    })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /** Expo: the whole ticket left the pass (served / handed over). */
  http.post(api('/ops/kds/tickets/:id/serve'), async ({ params, request }) => {
    await simulate('write')
    const user = requirePermission(request, ['kds.bump', 'orders.edit'])
    const { orderId, round } = parseTicketId(String(params.id))
    const order = findOrder(orderId)
    const now = new Date().toISOString()
    const items = order.items.filter((i) => i.round === round && i.kitchenStatus !== 'voided')
    for (const item of items) {
      item.startedAt ??= now
      item.readyAt ??= now
      item.kitchenStatus = 'served'
      item.servedAt = now
    }
    const allServed = order.items.every(
      (i) => i.kitchenStatus === 'served' || i.kitchenStatus === 'voided' || i.round === 0,
    )
    if (order.fulfilment === 'pickup' && allServed) {
      order.pickedUpAt = now
      emit('pickedUp', { order, actor: actorOf(user) })
    }
    if (!db.ops.bumps.some((b) => b.ticketId === String(params.id) && b.station === 'all'))
      db.ops.bumps.push({
        id: uid('bmp'),
        ticketId: String(params.id),
        orderId,
        round,
        station: 'all',
        at: now,
        by: actorOf(user),
        previous: [],
      })
    touch(order)
    recalc(order)
    emit('served', {
      order,
      actor: actorOf(user),
      data: { round, items: items.map((i) => i.nameEn) },
    })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),
]
