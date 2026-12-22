/**
 * HR read models for the mock API. To keep the saved mock database small, three months of
 * history are DERIVED instead of stored:
 *  - schedule: each employee's weekly rota, unless the week was saved from the scheduler
 *  - attendance: the scheduled shift + a deterministic "what happened" per employee and day,
 *    unless a real clock-in or a manager edit was stored
 */
import type {
  AttendanceRecord,
  AttendanceSummary,
} from '@/features/attendance/schemas/attendance.schema'
import {
  ALERT_DOCUMENTS,
  type Employee,
  EXPIRY_THRESHOLDS,
  type ExpiringDocument,
  salaryTotal,
} from '@/features/employees/schemas/employee.schema'
import type { LeaveRequest } from '@/features/leaves/schemas/leave.schema'
import { calculatePayrollLine, round2, splitTips } from '@/features/payroll/lib/payroll'
import type { PayrollLine, StaffPerformance } from '@/features/payroll/schemas/payroll.schema'
import {
  addDays,
  atTime,
  DAY_MS,
  dayKey,
  daysBetween,
  monthDays,
  segmentMinutes,
  weekDays,
  weekStartOf,
  weekdayIndex,
} from '@/features/scheduling/lib/dates'
import type { ScheduleShift } from '@/features/scheduling/schemas/schedule.schema'
import { db, persist } from '../db'
import { seededRandom, uid } from '../utils'

const MIN = 60_000

/* ─── Employees ─────────────────────────────────────────────────────────── */

export const employeeById = (id: string) => db.people.employees.find((e) => e.id === id)

export const employeeByUser = (userId: string) =>
  db.people.employees.find((e) => e.userId === userId && e.status !== 'terminated')

/** Employed on that day (hired, not terminated). */
export const employedOn = (e: Employee, date: string) =>
  e.hireDate <= date && e.status !== 'terminated'

export const monthlyGross = (e: Employee) => salaryTotal(e.salary)

/** AED per paid hour: gross ÷ 26 working days ÷ 8 hours (labour cost, not pay rate). */
export const hourlyCost = (e: Employee) => round2(monthlyGross(e) / 26 / 8)

/* ─── Schedule ──────────────────────────────────────────────────────────── */

const templateById = (id: string) => db.people.templates.find((t) => t.id === id)

function approvedLeave(employeeId: string, date: string) {
  return db.people.leaves.find(
    (l) => l.employeeId === employeeId && l.status === 'approved' && l.from <= date && l.to >= date,
  )
}

/** A week built from every employee's rota (approved leave days are left empty). */
export function generateWeek(weekStart: string): ScheduleShift[] {
  const shifts: ScheduleShift[] = []
  for (const e of db.people.employees) {
    const pattern = db.people.patterns[e.id]
    if (!pattern) continue
    weekDays(weekStart).forEach((date, i) => {
      const templateId = pattern[i]
      const template = templateId ? templateById(templateId) : null
      if (!template || !employedOn(e, date) || approvedLeave(e.id, date)) return
      shifts.push({
        id: `gen_${e.id}_${date}`,
        employeeId: e.id,
        date,
        templateId: template.id,
        segments: template.segments,
        branchId: e.branchId,
        note: '',
      })
    })
  }
  return shifts
}

export const weekShifts = (weekStart: string) =>
  db.people.scheduleWeeks[weekStart] ?? generateWeek(weekStart)

/** Shift lookup for a date range: `${employeeId}:${date}` → shift. */
export function shiftIndex(from: string, to: string) {
  const index = new Map<string, ScheduleShift>()
  for (let w = weekStartOf(from); w <= to; w = addDays(w, 7)) {
    for (const s of weekShifts(w)) {
      if (s.date >= from && s.date <= to) index.set(`${s.employeeId}:${s.date}`, s)
    }
  }
  return index
}

/** Mock forecast of net sales for a branch and day (weekends busier). */
export function forecastSales(branchId: string | null, date: string) {
  const base: Record<string, number> = { br_dxb01: 21000, br_mar02: 14000, br_jbr03: 12000 }
  const branches = branchId ? [branchId] : Object.keys(base)
  const weekend = [4, 5].includes(weekdayIndex(date)) // Fri, Sat
  return Math.round(
    branches.reduce((sum, b) => {
      const rng = seededRandom(`fc:${b}:${date}`)
      return sum + (base[b] ?? 9000) * (weekend ? 1.35 : 1) * (0.9 + rng() * 0.2)
    }, 0),
  )
}

/* ─── Attendance ────────────────────────────────────────────────────────── */

function emptyRecord(e: Employee, date: string): AttendanceRecord {
  return {
    id: `${e.id}:${date}`,
    employeeId: e.id,
    employeeName: e.name,
    department: e.department,
    branchId: e.branchId,
    date,
    scheduledIn: null,
    scheduledOut: null,
    actualIn: null,
    actualOut: null,
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    overtimeMinutes: 0,
    workedMinutes: 0,
    status: 'present',
    source: 'system',
    edited: null,
  }
}

export function scheduledBounds(shift: ScheduleShift) {
  const first = shift.segments[0]!
  const last = shift.segments[shift.segments.length - 1]!
  const start = atTime(shift.date, first.start)
  let end = atTime(shift.date, last.end)
  if (end <= start) end += DAY_MS
  return { start, end, minutes: segmentMinutes(shift.segments) }
}

/** Fills in late / early-leave / overtime / worked minutes from the in & out times. */
export function measure(
  record: AttendanceRecord,
  shift: ScheduleShift | null,
  now: number,
  tolerance = db.people.rules.lateToleranceMinutes,
): AttendanceRecord {
  if (record.status === 'onLeave' || record.status === 'absent' || !record.actualIn) {
    return { ...record, lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0, workedMinutes: 0 }
  }
  const inMs = Date.parse(record.actualIn)
  const outMs = record.actualOut ? Date.parse(record.actualOut) : null
  if (!shift) {
    const worked = Math.max(0, Math.round(((outMs ?? now) - inMs) / MIN))
    return {
      ...record,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      overtimeMinutes: 0,
      workedMinutes: worked,
    }
  }
  const { start, end, minutes } = scheduledBounds(shift)
  const late = Math.max(0, Math.round((inMs - start) / MIN))
  const early = outMs ? Math.max(0, Math.round((end - outMs) / MIN)) : 0
  const overtime = outMs ? Math.max(0, Math.round((outMs - end) / MIN)) : 0
  const breaks = Math.max(0, Math.round((end - start) / MIN) - minutes)
  const worked = Math.max(0, Math.round(((outMs ?? Math.min(now, end)) - inMs) / MIN) - breaks)
  return {
    ...record,
    lateMinutes: late,
    earlyLeaveMinutes: early,
    overtimeMinutes: overtime,
    workedMinutes: worked,
    status: late > tolerance ? 'late' : 'present',
  }
}

/** What happened on a past (or current) shift — deterministic per employee and day. */
function generatedRecord(
  e: Employee,
  date: string,
  shift: ScheduleShift,
  now: number,
): AttendanceRecord | null {
  const { start, end } = scheduledBounds(shift)
  if (start > now) return null
  const rng = seededRandom(`att:${e.id}:${date}`)
  const base: AttendanceRecord = {
    ...emptyRecord(e, date),
    scheduledIn: new Date(start).toISOString(),
    scheduledOut: new Date(end).toISOString(),
  }
  if (rng() < 0.03) {
    if (start + 90 * MIN > now) return null // not in yet — too early to call it an absence
    return { ...base, status: 'absent' }
  }
  const lateRoll = rng()
  const late =
    lateRoll < 0.15
      ? 11 + Math.floor(rng() * 24)
      : lateRoll < 0.45
        ? Math.floor(rng() * 9)
        : -Math.floor(rng() * 12)
  const inMs = start + late * MIN
  if (inMs > now) return null
  const outRoll = rng()
  const extra =
    outRoll < 0.12
      ? 30 + Math.floor(rng() * 90)
      : outRoll < 0.16
        ? -(15 + Math.floor(rng() * 45))
        : 0
  const outMs = end + extra * MIN
  return measure(
    {
      ...base,
      actualIn: new Date(inMs).toISOString(),
      actualOut: outMs <= now ? new Date(outMs).toISOString() : null,
      source: rng() < 0.75 ? 'pos' : 'mobile',
    },
    shift,
    now,
  )
}

/** Attendance for employees over a date range (only days with a shift, leave or a record). */
export function attendanceRange(
  from: string,
  to: string,
  employees: Employee[] = db.people.employees,
  now = Date.now(),
): AttendanceRecord[] {
  const today = dayKey(now)
  const last = to < today ? to : today
  if (from > last) return []
  const shifts = shiftIndex(from, last)
  const out: AttendanceRecord[] = []
  for (const date of daysBetween(from, last)) {
    for (const e of employees) {
      if (!employedOn(e, date)) continue
      const key = `${e.id}:${date}`
      const stored = db.people.attendance[key]
      const shift = shifts.get(key) ?? null
      if (stored) {
        out.push({ ...stored, employeeName: e.name, department: e.department })
        continue
      }
      const leave = approvedLeave(e.id, date)
      if (leave) {
        out.push({ ...emptyRecord(e, date), status: 'onLeave' })
        continue
      }
      if (!shift) continue
      const record = generatedRecord(e, date, shift, now)
      if (record) out.push(record)
    }
  }
  return out
}

export function summarize(records: AttendanceRecord[]): Map<string, AttendanceSummary> {
  const tolerance = db.people.rules.lateToleranceMinutes
  const map = new Map<string, AttendanceSummary>()
  for (const r of records) {
    let s = map.get(r.employeeId)
    if (!s) {
      s = {
        employeeId: r.employeeId,
        scheduledDays: 0,
        presentDays: 0,
        lateDays: 0,
        absentDays: 0,
        leaveDays: 0,
        lateMinutes: 0,
        deductibleLateMinutes: 0,
        overtimeMinutes: 0,
        workedMinutes: 0,
      }
      map.set(r.employeeId, s)
    }
    if (r.scheduledIn) s.scheduledDays++
    if (r.status === 'absent') s.absentDays++
    else if (r.status === 'onLeave') s.leaveDays++
    else {
      s.presentDays++
      if (r.status === 'late') s.lateDays++
    }
    s.lateMinutes += r.lateMinutes
    s.deductibleLateMinutes += Math.max(0, r.lateMinutes - tolerance)
    s.overtimeMinutes += r.overtimeMinutes
    s.workedMinutes += r.workedMinutes
  }
  return map
}

/** Records a clock-in or clock-out for today. */
export function clock(e: Employee, source: 'pos' | 'mobile', now = Date.now()) {
  const date = dayKey(now)
  const key = `${e.id}:${date}`
  const shift = shiftIndex(date, date).get(key) ?? null
  const saved = db.people.attendance[key]
  const current: AttendanceRecord | null = saved
    ? { ...saved, employeeName: e.name, department: e.department }
    : (attendanceRange(date, date, [e], now)[0] ?? null)
  const at = new Date(now).toISOString()
  let action: 'in' | 'out'
  let record: AttendanceRecord
  if (
    !current ||
    !current.actualIn ||
    current.status === 'absent' ||
    current.status === 'onLeave'
  ) {
    action = 'in'
    const bounds = shift ? scheduledBounds(shift) : null
    record = {
      ...emptyRecord(e, date),
      scheduledIn: bounds ? new Date(bounds.start).toISOString() : null,
      scheduledOut: bounds ? new Date(bounds.end).toISOString() : null,
      actualIn: at,
      source,
    }
  } else if (!current.actualOut) {
    action = 'out'
    record = { ...current, actualOut: at, source }
  } else {
    // Back after clocking out: re-open the day (out time cleared)
    action = 'in'
    record = { ...current, actualOut: null, source }
  }
  record = measure(record, shift, now)
  const { employeeName: _n, department: _d, ...stored } = record
  db.people.attendance[key] = stored
  persist()
  return { record, action, at }
}

/* ─── Leaves ────────────────────────────────────────────────────────────── */

export function leaveDays(from: string, to: string) {
  return Math.max(1, daysBetween(from, to).length)
}

export function leavesOverlapping(from: string, to: string, statuses = ['approved', 'pending']) {
  return db.people.leaves.filter((l) => statuses.includes(l.status) && l.from <= to && l.to >= from)
}

export function usedLeaveDays(employeeId: string, year: string, type: LeaveRequest['type']) {
  const from = `${year}-01-01`
  const to = `${year}-12-31`
  return db.people.leaves
    .filter((l) => l.employeeId === employeeId && l.type === type && l.from <= to && l.to >= from)
    .reduce(
      (acc, l) => {
        const days = daysBetween(l.from < from ? from : l.from, l.to > to ? to : l.to).length
        if (l.status === 'approved') acc.used += days
        if (l.status === 'pending') acc.pending += days
        return acc
      },
      { used: 0, pending: 0 },
    )
}

/* ─── Tips & payroll ────────────────────────────────────────────────────── */

/** Tips paid in a month (Dubai) at a branch — from POS payments on orders. */
export function tipsPool(period: string, branchId: string | null) {
  let pool = 0
  for (const o of db.orders) {
    if (branchId && o.branchId !== branchId) continue
    for (const p of o.payments) {
      if (p.tip > 0 && dayKey(Date.parse(p.createdAt)).startsWith(period)) pool += p.tip
    }
  }
  return round2(pool)
}

export function payrollEmployees(period: string, branchId: string | null) {
  const days = monthDays(period)
  const first = days[0]!
  const last = days[days.length - 1]!
  return db.people.employees.filter(
    (e) =>
      (!branchId || e.branchId === branchId) &&
      e.hireDate <= last &&
      (e.status !== 'terminated' || e.updatedAt.slice(0, 10) >= first),
  )
}

/** Computes every payroll line of a month (attendance, overtime, tips pool, advances). */
export function buildPayrollLines(
  period: string,
  branchId: string | null,
  now = Date.now(),
): PayrollLine[] {
  const days = monthDays(period)
  const employees = payrollEmployees(period, branchId)
  const records = attendanceRange(days[0]!, days[days.length - 1]!, employees, now)
  const summaries = summarize(records)
  const rules = db.people.rules

  // Tips: each branch's pool is split by hours among the eligible departments
  const tipsByEmployee: Record<string, number> = {}
  const branches = [...new Set(employees.map((e) => e.branchId))]
  for (const b of branches) {
    const pool = tipsPool(period, b)
    const hours = employees
      .filter((e) => e.branchId === b && rules.tipsDepartments.includes(e.department))
      .map((e) => ({
        employeeId: e.id,
        hours: (summaries.get(e.id)?.workedMinutes ?? 0) / 60,
      }))
    Object.assign(tipsByEmployee, splitTips(pool, hours))
  }

  return employees.map((e) =>
    calculatePayrollLine({
      employee: e,
      attendance: summaries.get(e.id) ?? {
        absentDays: 0,
        deductibleLateMinutes: 0,
        lateMinutes: 0,
        overtimeMinutes: 0,
      },
      rules,
      tips: tipsByEmployee[e.id] ?? 0,
      advances: db.people.advances,
      period,
    }),
  )
}

/* ─── Documents ─────────────────────────────────────────────────────────── */

export function expiringDocuments(withinDays: number, now = Date.now()): ExpiringDocument[] {
  const today = dayKey(now)
  const out: ExpiringDocument[] = []
  for (const e of db.people.employees) {
    if (e.status === 'terminated') continue
    for (const d of e.documents) {
      if (!d.expiresAt || !ALERT_DOCUMENTS.includes(d.type)) continue
      const daysLeft = Math.round(
        (Date.parse(`${d.expiresAt}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS,
      )
      if (daysLeft <= withinDays)
        out.push({
          employeeId: e.id,
          employeeName: e.name,
          branchId: e.branchId,
          type: d.type,
          expiresAt: d.expiresAt,
          daysLeft,
        })
    }
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft)
}

/** Adds a top-bar notification when a document crosses 30 / 15 / 7 days (once per threshold). */
export function syncDocumentNotifications(now = Date.now()) {
  let changed = false
  for (const doc of expiringDocuments(EXPIRY_THRESHOLDS[0], now)) {
    const threshold = [...EXPIRY_THRESHOLDS].reverse().find((t) => doc.daysLeft <= t)
    if (threshold == null) continue
    const key = `${doc.employeeId}:${doc.type}:${threshold}`
    if (db.people.notifiedDocs.includes(key)) continue
    db.people.notifiedDocs.push(key)
    db.notifications.unshift({
      id: uid('ntf'),
      kind: 'documentExpiry',
      params: { name: doc.employeeName, document: doc.type, days: doc.daysLeft },
      createdAt: new Date(now).toISOString(),
      read: false,
      link: `/employees/${doc.employeeId}?tab=documents`,
    })
    changed = true
  }
  if (changed) persist()
}

/* ─── Staff performance ─────────────────────────────────────────────────── */

export function staffPerformance(
  from: string,
  to: string,
  branchId: string | null,
): StaffPerformance[] {
  const rows = new Map<string, StaffPerformance>()
  const fromMs = Date.parse(`${from}T00:00:00+04:00`)
  const toMs = Date.parse(`${to}T23:59:59.999+04:00`)
  const row = (actor: { id: string; name: string }, role: 'waiter' | 'cashier', branch: string) => {
    const key = `${role}:${actor.id}`
    let r = rows.get(key)
    if (!r) {
      r = {
        userId: actor.id,
        name: actor.name,
        role,
        branchId: branch,
        orders: 0,
        sales: 0,
        averageTicket: 0,
        guests: 0,
        voids: 0,
        voidAmount: 0,
        tips: 0,
        rating: null,
        ratingsCount: 0,
      }
      rows.set(key, r)
    }
    return r
  }
  const ratings = new Map<string, number[]>()
  for (const o of db.orders) {
    const at = Date.parse(o.createdAt)
    if (at < fromMs || at > toMs || o.status === 'cancelled') continue
    if (branchId && o.branchId !== branchId) continue
    const actors: [{ id: string; name: string } | null, 'waiter' | 'cashier'][] = [
      [o.waiter, 'waiter'],
      [o.cashier, 'cashier'],
    ]
    for (const [actor, role] of actors) {
      if (!actor) continue
      const r = row(actor, role, o.branchId)
      r.orders++
      r.sales = round2(r.sales + o.totals.total)
      r.guests += o.guests
      r.tips = round2(r.tips + o.payments.reduce((s, p) => s + p.tip, 0))
      for (const i of o.items) {
        if (i.kitchenStatus === 'voided') {
          r.voids += i.quantity
          r.voidAmount = round2(r.voidAmount + i.unitPrice * i.quantity)
        }
      }
      if (o.rating && role === 'waiter') {
        const list = ratings.get(actor.id) ?? []
        list.push(o.rating.service)
        ratings.set(actor.id, list)
      }
    }
  }
  return [...rows.values()]
    .map((r) => {
      const list = r.role === 'waiter' ? (ratings.get(r.userId) ?? []) : []
      return {
        ...r,
        averageTicket: r.orders ? round2(r.sales / r.orders) : 0,
        rating: list.length ? round2(list.reduce((s, v) => s + v, 0) / list.length) : null,
        ratingsCount: list.length,
      }
    })
    .sort((a, b) => b.sales - a.sales)
}

/* ─── Labour cost (for dashboards & reports) ───────────────────────────── */

/** Scheduled labour cost and hours for a date range (planned, from the schedule). */
export function scheduledLabour(from: string, to: string, branchId: string | null) {
  const shifts = shiftIndex(from, to)
  let cost = 0
  let minutes = 0
  for (const s of shifts.values()) {
    if (branchId && s.branchId !== branchId) continue
    const e = employeeById(s.employeeId)
    if (!e) continue
    const m = segmentMinutes(s.segments)
    minutes += m
    cost += (m / 60) * hourlyCost(e)
  }
  const forecast = daysBetween(from, to).reduce((sum, d) => sum + forecastSales(branchId, d), 0)
  return { cost: round2(cost), hours: round2(minutes / 60), forecast }
}

export const todayKey = () => dayKey(Date.now())
export { addDays, dayKey }
