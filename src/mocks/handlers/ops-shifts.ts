/** Cashier shifts: open with a cash count, cash in/out, X report, close with a Z report. */
import { http, HttpResponse } from 'msw'
import { toAed, toFils } from '@/features/cart/lib/pricing'
import { buildShiftReport } from '@/features/shifts/lib/shift-report'
import {
  type CashCount,
  type CashMovementRequest,
  type CloseShiftRequest,
  countTotal,
  DENOMINATIONS,
  type OpenShiftRequest,
  type Shift,
} from '@/features/shifts/schemas/shift.schema'
import { db, persist } from '../db'
import { actorOf, branchFor, can, consumeApproval, MIN, openShiftOf } from '../ops/core'
import { audit, currentUser, fail, requirePermission, simulate, uid } from '../utils'

const api = (path: string) => `*/api${path}`

function cleanCount(count: CashCount | undefined): CashCount {
  const out: CashCount = {}
  for (const d of DENOMINATIONS) {
    const n = Math.floor(Number(count?.[String(d)] ?? 0))
    if (n > 0) out[String(d)] = Math.min(n, 9999)
  }
  return out
}

function findShift(id: string) {
  const shift = db.ops.shifts.find((s) => s.id === id)
  if (!shift) throw fail(404, 'SHIFT_NOT_FOUND', 'Shift not found.')
  return shift
}

/** Orders that touch the shift (created in it, paid in it, refunded in it). */
const shiftOrders = (shift: Shift) => {
  const since = new Date(shift.openedAt).getTime() - 60 * MIN
  return db.orders.filter(
    (o) =>
      new Date(o.createdAt).getTime() >= since - 24 * 60 * MIN &&
      (o.shiftId === shift.id ||
        o.payments.some((p) => p.shiftId === shift.id) ||
        o.refunds.some((r) => r.shiftId === shift.id)),
  )
}

function summary(shift: Shift) {
  const report = buildShiftReport(shift, shiftOrders(shift), 'X')
  return {
    ...shift,
    summary: {
      ordersCount: report.ordersCount,
      collected: report.collected,
      expectedCash: report.cash.expected,
    },
  }
}

export const opsShiftHandlers = [
  http.get(api('/ops/shifts/current'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, ['pos.view'])
    const shift = openShiftOf(user.id)
    return HttpResponse.json(shift ? summary(shift) : null)
  }),

  http.get(api('/ops/shifts'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, ['pos.view'])
    const url = new URL(request.url)
    const branch = branchFor(user, url.searchParams.get('branchId'))
    const mineOnly = !can(user, 'pos.approve')
    const shifts = db.ops.shifts
      .filter((s) => s.branchId === branch.id && (!mineOnly || s.cashier.id === user.id))
      .slice(0, 40)
      .map(summary)
    return HttpResponse.json(shifts)
  }),

  http.post(api('/ops/shifts/open'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['pos.pay'])
    const body = (await request.json()) as OpenShiftRequest & { branchId?: string }
    if (!user.pin || user.pin !== body.pin) throw fail(422, 'INVALID_PIN', 'Incorrect PIN.')
    if (openShiftOf(user.id))
      throw fail(409, 'SHIFT_ALREADY_OPEN', 'You already have an open shift.')
    const branch = branchFor(user, body.branchId)
    const openingCount = cleanCount(body.openingCount)
    const shift: Shift = {
      id: uid('shf'),
      number: `S-${db.ops.nextShiftNumber++}`,
      branchId: branch.id,
      cashier: actorOf(user),
      status: 'open',
      openedAt: new Date().toISOString(),
      closedAt: null,
      openingCash: countTotal(openingCount),
      openingCount,
      closingCount: null,
      countedCash: null,
      expectedCash: null,
      difference: null,
      closedBy: null,
      approvedBy: null,
      note: '',
      movements: [],
    }
    db.ops.shifts.unshift(shift)
    audit(user, 'opened', 'pos', { id: shift.id, label: `Shift ${shift.number}` }, [
      { field: 'openingCash', before: null, after: shift.openingCash },
    ])
    persist()
    return HttpResponse.json(summary(shift), { status: 201 })
  }),

  http.get(api('/ops/shifts/:id'), async ({ params, request }) => {
    await simulate()
    requirePermission(request, ['pos.view'])
    return HttpResponse.json(summary(findShift(String(params.id))))
  }),

  http.get(api('/ops/shifts/:id/report'), async ({ params, request }) => {
    await simulate()
    requirePermission(request, ['pos.view'])
    const shift = findShift(String(params.id))
    const kind = shift.status === 'closed' ? 'Z' : 'X'
    return HttpResponse.json(buildShiftReport(shift, shiftOrders(shift), kind))
  }),

  http.post(api('/ops/shifts/:id/movements'), async ({ params, request }) => {
    await simulate('write')
    const user = currentUser(request)
    const shift = findShift(String(params.id))
    if (shift.status !== 'open') throw fail(409, 'SHIFT_CLOSED', 'This shift is closed.')
    if (shift.cashier.id !== user.id && !can(user, 'pos.approve'))
      throw fail(403, 'FORBIDDEN', 'This is not your shift.')
    const body = (await request.json()) as CashMovementRequest
    const amount = toAed(toFils(Number(body.amount)))
    if (!(amount > 0))
      throw fail(422, 'VALIDATION_ERROR', 'Enter an amount.', { amount: 'validation.positive' })
    if (!body.reason?.trim())
      throw fail(422, 'VALIDATION_ERROR', 'Choose a reason.', { reason: 'validation.required' })
    let approvedBy = null
    if (body.type === 'out') {
      const needs = !can(user, 'pos.openDrawer') || amount > db.ops.settings.cashOutLimit
      if (needs) approvedBy = consumeApproval(body.approvalId, 'cashOut')
      const report = buildShiftReport(shift, shiftOrders(shift), 'X')
      if (toFils(amount) > toFils(report.cash.expected))
        throw fail(422, 'NOT_ENOUGH_CASH', 'There is not that much cash in the drawer.')
    }
    shift.movements.push({
      id: uid('cm'),
      type: body.type === 'in' ? 'in' : 'out',
      amount,
      reason: body.reason.trim().slice(0, 80),
      at: new Date().toISOString(),
      by: actorOf(user),
      approvedBy,
    })
    audit(
      user,
      body.type === 'in' ? 'cashIn' : 'cashOut',
      'pos',
      { id: shift.id, label: `Shift ${shift.number}` },
      [
        { field: 'amount', before: null, after: amount },
        { field: 'reason', before: null, after: body.reason },
        { field: 'approvedBy', before: null, after: approvedBy?.name ?? null },
      ],
    )
    persist()
    return HttpResponse.json(summary(shift))
  }),

  http.post(api('/ops/shifts/:id/close'), async ({ params, request }) => {
    await simulate('write')
    const user = currentUser(request)
    const shift = findShift(String(params.id))
    if (shift.status !== 'open') throw fail(409, 'SHIFT_CLOSED', 'This shift is already closed.')
    if (shift.cashier.id !== user.id && !can(user, 'pos.approve'))
      throw fail(403, 'FORBIDDEN', 'This is not your shift.')
    const body = (await request.json()) as CloseShiftRequest
    const closingCount = cleanCount(body.closingCount)
    const counted = countTotal(closingCount)
    const x = buildShiftReport(shift, shiftOrders(shift), 'X')
    const difference = toAed(toFils(counted) - toFils(x.cash.expected))
    let approvedBy = null
    if (Math.abs(difference) > db.ops.settings.shiftDifferenceThreshold) {
      try {
        approvedBy = consumeApproval(body.approvalId, 'closeShift')
      } catch {
        throw fail(403, 'APPROVAL_REQUIRED', 'The cash difference needs a manager.', undefined, {
          action: 'closeShift',
          difference,
          threshold: db.ops.settings.shiftDifferenceThreshold,
        })
      }
    }
    Object.assign(shift, {
      status: 'closed',
      closedAt: new Date().toISOString(),
      closingCount,
      countedCash: counted,
      expectedCash: x.cash.expected,
      difference,
      closedBy: actorOf(user),
      approvedBy,
      note: (body.note ?? '').trim().slice(0, 200),
    } satisfies Partial<Shift>)
    audit(user, 'closed', 'pos', { id: shift.id, label: `Shift ${shift.number}` }, [
      { field: 'expectedCash', before: null, after: x.cash.expected },
      { field: 'countedCash', before: null, after: counted },
      { field: 'difference', before: null, after: difference },
      { field: 'approvedBy', before: null, after: approvedBy?.name ?? null },
    ])
    persist()
    return HttpResponse.json(buildShiftReport(shift, shiftOrders(shift), 'Z'))
  }),
]
