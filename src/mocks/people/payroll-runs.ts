import { payrollTotals, round2 } from '@/features/payroll/lib/payroll'
import type { PaidFrom, PayrollRun } from '@/features/payroll/schemas/payroll.schema'
import { addMonths, monthDays, monthKey } from '@/features/scheduling/lib/dates'
import { db } from '../db'
import { uid } from '../utils'
import { buildPayrollLines, dayKey, syncDocumentNotifications } from './hr'

type Actor = { id: string; name: string }

export function nextRunNumber() {
  const max = db.people.payrollRuns.reduce(
    (m, r) => Math.max(m, Number(r.number.slice(3)) || 0),
    1000,
  )
  return `PR-${max + 1}`
}

/** Creates a draft run for a month — every line computed from attendance, tips and advances. */
export function createPayrollRun(
  period: string,
  branchId: string | null,
  actor: Actor,
  now = Date.now(),
): PayrollRun {
  const lines = buildPayrollLines(period, branchId, now)
  return {
    id: uid('pay'),
    number: nextRunNumber(),
    period,
    branchId,
    status: 'draft',
    lines,
    totals: payrollTotals(lines),
    createdAt: new Date(now).toISOString(),
    createdBy: actor,
    approvedAt: null,
    approvedBy: null,
    paidAt: null,
    paidFrom: null,
  }
}

/** Marks a run paid and settles the advance instalments it deducted. */
export function payPayrollRun(run: PayrollRun, paidFrom: PaidFrom, now = Date.now()) {
  run.status = 'paid'
  run.paidAt = new Date(now).toISOString()
  run.paidFrom = paidFrom
  for (const line of run.lines) {
    if (!line.deductions.advance) continue
    let left = line.deductions.advance
    for (const id of line.advanceIds) {
      const adv = db.people.advances.find((a) => a.id === id)
      if (!adv || adv.status !== 'active' || left <= 0) continue
      const paid = round2(Math.min(adv.instalmentAmount, adv.remaining, left))
      left = round2(left - paid)
      adv.paidInstalments += 1
      adv.remaining = round2(adv.remaining - paid)
      if (adv.remaining <= 0 || adv.paidInstalments >= adv.instalments) {
        adv.remaining = 0
        adv.status = 'settled'
      }
    }
  }
}

/**
 * Runs once the whole seed exists (`db` points at it): the last three months are paid
 * payroll runs for all branches, and document-expiry alerts reach the notification bell.
 */
export function finalizePeople(now: number) {
  const current = monthKey(dayKey(now))
  const owner = db.users.find((u) => u.id === 'usr_owner')
  const accountant = db.users.find((u) => u.id === 'usr_accountant')
  const ownerActor = { id: owner?.id ?? 'usr_owner', name: owner?.name ?? 'Owner' }
  const accountantActor = {
    id: accountant?.id ?? 'usr_accountant',
    name: accountant?.name ?? 'Accountant',
  }
  for (const offset of [-3, -2, -1]) {
    const period = addMonths(current, offset)
    const days = monthDays(period)
    const last = days[days.length - 1]!
    const created = Date.parse(`${last}T10:00:00+04:00`) - 2 * 86_400_000
    const run = createPayrollRun(period, null, accountantActor, now)
    run.createdAt = new Date(created).toISOString()
    run.status = 'approved'
    run.approvedAt = new Date(created + 86_400_000).toISOString()
    run.approvedBy = ownerActor
    payPayrollRun(run, 'bank', Date.parse(`${last}T12:00:00+04:00`))
    db.people.payrollRuns.unshift(run)
  }
  db.people.notifiedDocs = []
  syncDocumentNotifications(now)
}
