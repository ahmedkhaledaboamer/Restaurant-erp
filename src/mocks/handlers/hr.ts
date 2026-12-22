import { http, HttpResponse } from 'msw'
import type {
  AttendanceEditPayload,
  AttendanceRecord,
  CheckInStatus,
  ClockResult,
} from '@/features/attendance/schemas/attendance.schema'
import {
  ALERT_DOCUMENTS,
  salaryTotal,
  type DocumentPayload,
  type Employee,
  type EmployeePayload,
  type EmployeeRow,
} from '@/features/employees/schemas/employee.schema'
import type {
  LeaveBalance,
  LeavePayload,
  LeaveRequest,
  LeaveType,
} from '@/features/leaves/schemas/leave.schema'
import {
  applyLinePatch,
  calculatePayrollLine,
  payrollTotals,
  round2,
} from '@/features/payroll/lib/payroll'
import type {
  AdvancePayload,
  HrRules,
  PaidFrom,
  PayrollLinePatch,
  PayrollRun,
} from '@/features/payroll/schemas/payroll.schema'
import {
  addMonths,
  daysBetween,
  diffDays,
  monthDays,
  monthKey,
  weekDays,
  weekStartOf,
} from '@/features/scheduling/lib/dates'
import type { ScheduleShift, ScheduleWeek } from '@/features/scheduling/schemas/schedule.schema'
import { db, persist, type UserRecord } from '../db'
import {
  attendanceRange,
  clock,
  dayKey,
  employeeById,
  employeeByUser,
  expiringDocuments,
  forecastSales,
  hourlyCost,
  leaveDays,
  leavesOverlapping,
  measure,
  scheduledLabour,
  shiftIndex,
  staffPerformance,
  summarize,
  syncDocumentNotifications,
  usedLeaveDays,
  weekShifts,
} from '../people/hr'
import { createPayrollRun, payPayrollRun } from '../people/payroll-runs'
import {
  applyListQuery,
  audit,
  currentUser,
  diff,
  fail,
  requirePermission,
  simulate,
  uid,
} from '../utils'

const api = (path: string) => `*/api${path}`
const today = () => dayKey(Date.now())

/** Mock branch coordinates for the GPS check-in (the branch model has no location yet). */
export const BRANCH_COORDS: Record<string, { lat: number; lng: number }> = {
  br_dxb01: { lat: 25.1972, lng: 55.2744 },
  br_mar02: { lat: 25.0805, lng: 55.1403 },
  br_jbr03: { lat: 25.078, lng: 55.133 },
  br_bby04: { lat: 25.1865, lng: 55.262 },
}
const CHECK_IN_RADIUS = 200

function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return Math.round(6_371_000 * 2 * Math.asin(Math.sqrt(h)))
}

/* ─── Employees ─────────────────────────────────────────────────────────── */

function findEmployee(id: string) {
  const e = employeeById(id)
  if (!e) throw fail(404, 'NOT_FOUND', 'Employee not found.')
  return e
}

function toRow(e: Employee, day = today()): EmployeeRow {
  let nearestExpiryDays: number | null = null
  let nearestExpiryType: EmployeeRow['nearestExpiryType'] = null
  for (const d of e.documents) {
    if (!d.expiresAt || !ALERT_DOCUMENTS.includes(d.type)) continue
    const days = diffDays(day, d.expiresAt)
    if (nearestExpiryDays == null || days < nearestExpiryDays) {
      nearestExpiryDays = days
      nearestExpiryType = d.type
    }
  }
  const expiry = (type: string) => e.documents.find((d) => d.type === type)?.expiresAt || null
  return {
    ...e,
    nearestExpiryDays,
    nearestExpiryType,
    visaExpiresAt: expiry('visa'),
    healthCardExpiresAt: expiry('healthCard'),
    monthlyGross: salaryTotal(e.salary),
    userName: e.userId ? (db.users.find((u) => u.id === e.userId)?.name ?? null) : null,
  }
}

const EMPLOYEE_AUDITED: (keyof Employee)[] = [
  'name',
  'jobTitle',
  'department',
  'branchId',
  'phone',
  'email',
  'status',
  'iban',
  'bankName',
  'userId',
]

function assertUniqueUserLink(userId: string | null, exceptId?: string) {
  if (!userId) return
  if (db.people.employees.some((e) => e.userId === userId && e.id !== exceptId))
    throw fail(409, 'USER_ALREADY_LINKED', 'This user is already linked to another employee.', {
      userId: 'hr.errors.userLinked',
    })
}

function fromPayload(body: EmployeePayload) {
  return {
    name: body.name,
    jobTitle: body.jobTitle,
    department: body.department,
    branchId: body.branchId,
    phone: `+971${body.phone}`,
    email: body.email || null,
    nationality: body.nationality,
    gender: body.gender,
    birthDate: body.birthDate || null,
    hireDate: body.hireDate,
    status: body.status,
    salary: body.salary,
    iban: body.iban,
    bankName: body.bankName,
    userId: body.userId,
    annualLeaveDays: body.annualLeaveDays,
  }
}

/* ─── Leaves ────────────────────────────────────────────────────────────── */

const ENTITLEMENT: Record<LeaveType, (e: Employee) => number | null> = {
  annual: (e) => e.annualLeaveDays,
  sick: () => 15,
  emergency: () => 5,
  unpaid: () => null,
}

function balances(e: Employee, year: string): LeaveBalance[] {
  return (['annual', 'sick', 'emergency', 'unpaid'] as LeaveType[]).map((type) => {
    const { used, pending } = usedLeaveDays(e.id, year, type)
    const entitlement = ENTITLEMENT[type](e)
    return {
      type,
      entitlement,
      used,
      pending,
      remaining: entitlement == null ? null : Math.max(0, entitlement - used - pending),
    }
  })
}

function findLeave(id: string) {
  const l = db.people.leaves.find((x) => x.id === id)
  if (!l) throw fail(404, 'NOT_FOUND', 'Leave request not found.')
  return l
}

/* ─── Payroll ───────────────────────────────────────────────────────────── */

function findRun(id: string) {
  const r = db.people.payrollRuns.find((x) => x.id === id)
  if (!r) throw fail(404, 'NOT_FOUND', 'Payroll run not found.')
  return r
}

const summaryOf = ({ lines: _lines, ...rest }: PayrollRun) => rest

function assertDraft(run: PayrollRun) {
  if (run.status !== 'draft')
    throw fail(409, 'RUN_LOCKED', 'Only draft payroll runs can be changed.')
}

/* ─── Attendance ────────────────────────────────────────────────────────── */

function attendanceWindow(url: URL) {
  const t = today()
  const from = url.searchParams.get('dateFrom') || `${monthKey(t)}-01`
  let to = url.searchParams.get('dateTo') || t
  if (diffDays(from, to) > 92) to = daysBetween(from, to)[92]!
  return { from, to }
}

function scopedEmployees(url: URL) {
  const branch = url.searchParams.get('branch') || url.searchParams.get('branchId')
  const branches = branch ? branch.split(',') : null
  return db.people.employees.filter((e) => !branches || branches.includes(e.branchId))
}

const actorOf = (u: UserRecord) => ({ id: u.id, name: u.name })

export const hrHandlers = [
  /* Employees */
  http.get(api('/hr/employees'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'employees.view')
    const day = today()
    const rows = db.people.employees.map((e) => toRow(e, day))
    return HttpResponse.json(
      applyListQuery(rows, new URL(request.url), {
        search: (e) => [e.name, e.code, e.phone, e.email, e.iban],
        filters: {
          department: { type: 'in', get: (e) => e.department },
          jobTitle: { type: 'in', get: (e) => e.jobTitle },
          branch: { type: 'in', get: (e) => e.branchId },
          status: { type: 'in', get: (e) => e.status },
          nationality: { type: 'in', get: (e) => e.nationality },
          expiry: { type: 'numberRange', get: (e) => e.nearestExpiryDays },
          hireDate: { type: 'dateRange', get: (e) => `${e.hireDate}T08:00:00+04:00` },
        },
        sorters: {
          name: (e) => e.name,
          code: (e) => e.code,
          jobTitle: (e) => e.jobTitle,
          department: (e) => e.department,
          status: (e) => e.status,
          hireDate: (e) => e.hireDate,
          monthlyGross: (e) => e.monthlyGross,
          nearestExpiryDays: (e) => e.nearestExpiryDays,
        },
        defaultSort: [{ id: 'code', desc: false }],
      }),
    )
  }),

  /** Lightweight list for pickers (scheduling, leaves, advances…). */
  http.get(api('/hr/employees/options'), async ({ request }) => {
    await simulate()
    requirePermission(request, [
      'employees.view',
      'attendance.view',
      'payroll.view',
      'reservations.view',
    ])
    return HttpResponse.json(
      db.people.employees
        .filter((e) => e.status !== 'terminated')
        .map((e) => ({
          id: e.id,
          code: e.code,
          name: e.name,
          department: e.department,
          jobTitle: e.jobTitle,
          branchId: e.branchId,
          userId: e.userId,
        })),
    )
  }),

  http.get(api('/hr/employees/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'employees.view')
    return HttpResponse.json(toRow(findEmployee(String(params.id))))
  }),

  /** Profile side data: this month's attendance, leave balances, advances and payslips. */
  http.get(api('/hr/employees/:id/overview'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'employees.view')
    const e = findEmployee(String(params.id))
    const t = today()
    const records = attendanceRange(`${monthKey(t)}-01`, t, [e])
    return HttpResponse.json({
      attendance: summarize(records).get(e.id) ?? null,
      recent: records.slice(-14).reverse(),
      leaveBalances: balances(e, t.slice(0, 4)),
      leaves: db.people.leaves
        .filter((l) => l.employeeId === e.id)
        .sort((a, b) => b.from.localeCompare(a.from)),
      advances: db.people.advances.filter((a) => a.employeeId === e.id),
      payslips: db.people.payrollRuns
        .filter((r) => r.lines.some((l) => l.employeeId === e.id))
        .map((r) => ({
          runId: r.id,
          number: r.number,
          period: r.period,
          status: r.status,
          paidAt: r.paidAt,
          net: r.lines.find((l) => l.employeeId === e.id)!.net,
        })),
    })
  }),

  http.post(api('/hr/employees'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'employees.create')
    const body = (await request.json()) as EmployeePayload
    assertUniqueUserLink(body.userId)
    const max = db.people.employees.reduce((m, e) => Math.max(m, Number(e.code.slice(4))), 1000)
    const now = new Date().toISOString()
    const employee: Employee = {
      id: uid('emp'),
      code: `EMP-${max + 1}`,
      photoUrl: null,
      documents: [],
      emergencyContact: null,
      rating: null,
      createdAt: now,
      updatedAt: now,
      ...fromPayload(body),
    }
    db.people.employees.push(employee)
    // New staff work the default rota for their department until the schedule is edited
    db.people.patterns[employee.id] = Array.from({ length: 7 }, (_, d) =>
      d >= 5 ? null : employee.department === 'management' ? 'office' : 'morning',
    )
    audit(actor, 'created', 'employees', { id: employee.id, label: employee.name })
    persist()
    return HttpResponse.json(toRow(employee), { status: 201 })
  }),

  http.patch(api('/hr/employees/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'employees.edit')
    const e = findEmployee(String(params.id))
    const body = (await request.json()) as EmployeePayload
    assertUniqueUserLink(body.userId, e.id)
    const before = { ...e }
    Object.assign(e, fromPayload(body), { updatedAt: new Date().toISOString() })
    const changes = diff(before, e, EMPLOYEE_AUDITED)
    if (JSON.stringify(before.salary) !== JSON.stringify(e.salary))
      changes.push({
        field: 'salary',
        before: salaryTotal(before.salary),
        after: salaryTotal(e.salary),
      })
    audit(actor, 'updated', 'employees', { id: e.id, label: e.name }, changes)
    persist()
    return HttpResponse.json(toRow(e))
  }),

  http.delete(api('/hr/employees/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'employees.delete')
    const e = findEmployee(String(params.id))
    if (db.people.payrollRuns.some((r) => r.lines.some((l) => l.employeeId === e.id)))
      return fail(
        409,
        'EMPLOYEE_HAS_PAYROLL',
        'This employee has payroll history. Set the status to terminated instead.',
      )
    db.people.employees = db.people.employees.filter((x) => x.id !== e.id)
    delete db.people.patterns[e.id]
    audit(actor, 'deleted', 'employees', { id: e.id, label: e.name })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  http.put(api('/hr/employees/:id/documents/:type'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'employees.edit')
    const e = findEmployee(String(params.id))
    const body = (await request.json()) as DocumentPayload
    const doc = {
      type: body.type,
      number: body.number,
      issuedAt: body.issuedAt || null,
      expiresAt: body.expiresAt || null,
      fileName: body.fileName,
      previewUrl: body.previewUrl,
    }
    const index = e.documents.findIndex((d) => d.type === String(params.type))
    if (index >= 0) e.documents[index] = doc
    else e.documents.push(doc)
    e.updatedAt = new Date().toISOString()
    // A renewed document can raise new alerts later — forget the old ones
    db.people.notifiedDocs = db.people.notifiedDocs.filter(
      (k) => !k.startsWith(`${e.id}:${doc.type}:`),
    )
    audit(actor, 'updated', 'employees', { id: e.id, label: e.name }, [
      { field: `document.${doc.type}`, before: null, after: doc.expiresAt },
    ])
    syncDocumentNotifications()
    persist()
    return HttpResponse.json(toRow(e))
  }),

  http.delete(api('/hr/employees/:id/documents/:type'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'employees.edit')
    const e = findEmployee(String(params.id))
    e.documents = e.documents.filter((d) => d.type !== String(params.type))
    audit(actor, 'deleted', 'employees', { id: e.id, label: e.name }, [
      { field: `document.${String(params.type)}`, before: 'on file', after: null },
    ])
    persist()
    return HttpResponse.json(toRow(e))
  }),

  http.get(api('/hr/documents/expiring'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['employees.view', 'dashboard.view'])
    const within = Number(new URL(request.url).searchParams.get('within')) || 30
    syncDocumentNotifications()
    return HttpResponse.json(expiringDocuments(within))
  }),

  /* Schedule */
  http.get(api('/hr/schedule'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'attendance.view')
    const url = new URL(request.url)
    const weekStart = weekStartOf(url.searchParams.get('week') || today())
    const branchId = url.searchParams.get('branchId') || null
    const days = weekDays(weekStart)
    const employees = db.people.employees.filter(
      (e) =>
        e.status !== 'terminated' &&
        e.hireDate <= days[6]! &&
        (!branchId || e.branchId === branchId),
    )
    const ids = new Set(employees.map((e) => e.id))
    const week: ScheduleWeek = {
      weekStart,
      days,
      employees: employees.map((e) => ({
        id: e.id,
        name: e.name,
        department: e.department,
        jobTitle: e.jobTitle,
        branchId: e.branchId,
        hourlyCost: hourlyCost(e),
      })),
      shifts: weekShifts(weekStart).filter((s) => ids.has(s.employeeId)),
      leaves: leavesOverlapping(days[0]!, days[6]!)
        .filter((l) => ids.has(l.employeeId))
        .flatMap((l) =>
          daysBetween(l.from < days[0]! ? days[0]! : l.from, l.to > days[6]! ? days[6]! : l.to).map(
            (date) => ({
              employeeId: l.employeeId,
              date,
              type: l.type,
              status: l.status as 'approved' | 'pending',
            }),
          ),
        ),
      forecast: Object.fromEntries(days.map((d) => [d, forecastSales(branchId, d)])),
      templates: db.people.templates,
      maxWeeklyHours: db.people.rules.maxWeeklyHours,
      edited: Boolean(db.people.scheduleWeeks[weekStart]),
    }
    return HttpResponse.json(week)
  }),

  /** Saves the week's shifts for the employees in scope (one branch or all). */
  http.put(api('/hr/schedule'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'attendance.edit')
    const body = (await request.json()) as {
      weekStart: string
      branchId: string | null
      shifts: ScheduleShift[]
    }
    const weekStart = weekStartOf(body.weekStart)
    const scope = new Set(
      db.people.employees
        .filter((e) => !body.branchId || e.branchId === body.branchId)
        .map((e) => e.id),
    )
    const kept = weekShifts(weekStart).filter((s) => !scope.has(s.employeeId))
    const days = new Set(weekDays(weekStart))
    const incoming = body.shifts
      .filter((s) => scope.has(s.employeeId) && days.has(s.date))
      .map((s) => ({ ...s, id: s.id || uid('shf') }))
    db.people.scheduleWeeks[weekStart] = [...kept, ...incoming]
    audit(
      actor,
      'updated',
      'attendance',
      { id: `week_${weekStart}`, label: `Schedule ${weekStart}` },
      [{ field: 'shifts', before: null, after: incoming.length }],
    )
    persist()
    return HttpResponse.json({ ok: true })
  }),

  /** Copies last week's shifts (for the employees in scope) into this week. */
  http.post(api('/hr/schedule/copy-previous'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'attendance.edit')
    const body = (await request.json()) as { weekStart: string; branchId: string | null }
    const weekStart = weekStartOf(body.weekStart)
    const previous = weekDays(weekStart)[0]!
    const prevStart = weekStartOf(dayKey(Date.parse(`${previous}T12:00:00Z`) - 7 * 86_400_000))
    const scope = new Set(
      db.people.employees
        .filter((e) => !body.branchId || e.branchId === body.branchId)
        .map((e) => e.id),
    )
    const copied = weekShifts(prevStart)
      .filter((s) => scope.has(s.employeeId))
      .map((s) => ({
        ...s,
        id: uid('shf'),
        date: weekDays(weekStart)[weekDays(prevStart).indexOf(s.date)]!,
      }))
    db.people.scheduleWeeks[weekStart] = [
      ...weekShifts(weekStart).filter((s) => !scope.has(s.employeeId)),
      ...copied,
    ]
    audit(
      actor,
      'updated',
      'attendance',
      { id: `week_${weekStart}`, label: `Schedule ${weekStart}` },
      [{ field: 'copiedFrom', before: null, after: prevStart }],
    )
    persist()
    return HttpResponse.json({ ok: true, copied: copied.length })
  }),

  /* Attendance */
  http.get(api('/hr/attendance'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'attendance.view')
    const url = new URL(request.url)
    const { from, to } = attendanceWindow(url)
    const records = attendanceRange(from, to, scopedEmployees(url))
    url.searchParams.delete('dateFrom')
    url.searchParams.delete('dateTo')
    return HttpResponse.json(
      applyListQuery(records, url, {
        search: (r) => [r.employeeName],
        filters: {
          department: { type: 'in', get: (r) => r.department },
          status: { type: 'in', get: (r) => r.status },
          source: { type: 'in', get: (r) => r.source },
          employee: { type: 'in', get: (r) => r.employeeId },
          edited: { type: 'in', get: (r) => (r.edited ? 'yes' : 'no') },
        },
        sorters: {
          date: (r) => r.date,
          employeeName: (r) => r.employeeName,
          actualIn: (r) => r.actualIn,
          lateMinutes: (r) => r.lateMinutes,
          overtimeMinutes: (r) => r.overtimeMinutes,
          workedMinutes: (r) => r.workedMinutes,
          status: (r) => r.status,
        },
        defaultSort: [
          { id: 'date', desc: true },
          { id: 'employeeName', desc: false },
        ],
      }),
    )
  }),

  /** Per-employee totals for a range (monthly calendar header, dashboards, payroll preview). */
  http.get(api('/hr/attendance/summary'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['attendance.view', 'dashboard.view'])
    const url = new URL(request.url)
    const { from, to } = attendanceWindow(url)
    const employees = scopedEmployees(url)
    const map = summarize(attendanceRange(from, to, employees))
    return HttpResponse.json(
      employees
        .filter((e) => map.has(e.id))
        .map((e) => ({ ...map.get(e.id)!, employeeName: e.name, department: e.department })),
    )
  }),

  /** One employee's month, day by day (calendar view). */
  http.get(api('/hr/attendance/calendar'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'attendance.view')
    const url = new URL(request.url)
    const e = findEmployee(url.searchParams.get('employeeId') ?? '')
    const days = monthDays(url.searchParams.get('month') || monthKey(today()))
    return HttpResponse.json({
      employee: { id: e.id, name: e.name, branchId: e.branchId },
      days,
      records: attendanceRange(days[0]!, days[days.length - 1]!, [e]),
      shifts: [...shiftIndex(days[0]!, days[days.length - 1]!).values()].filter(
        (s) => s.employeeId === e.id,
      ),
    })
  }),

  http.patch(api('/hr/attendance/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'attendance.edit')
    const [employeeId, date] = String(params.id).split(':')
    const e = findEmployee(employeeId ?? '')
    const body = (await request.json()) as AttendanceEditPayload
    if (!body.reason?.trim())
      return fail(422, 'VALIDATION', 'A reason is required.', { reason: 'validation.required' })
    const current =
      attendanceRange(date!, date!, [e]).find((r) => r.date === date) ??
      ({
        id: `${e.id}:${date}`,
        employeeId: e.id,
        employeeName: e.name,
        department: e.department,
        branchId: e.branchId,
        date: date!,
        scheduledIn: null,
        scheduledOut: null,
        actualIn: null,
        actualOut: null,
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 0,
        workedMinutes: 0,
        status: 'absent',
        source: 'manual',
        edited: null,
      } satisfies AttendanceRecord)
    const shift = shiftIndex(date!, date!).get(`${e.id}:${date}`) ?? null
    let next: AttendanceRecord = {
      ...current,
      actualIn: body.actualIn,
      actualOut: body.actualOut,
      source: 'manual',
      edited: { by: actor.name, reason: body.reason.trim(), at: new Date().toISOString() },
    }
    if (body.status === 'absent' || body.status === 'onLeave' || !body.actualIn) {
      next = {
        ...next,
        status: body.actualIn ? body.status : body.status === 'onLeave' ? 'onLeave' : 'absent',
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 0,
        workedMinutes: 0,
      }
      if (!body.actualIn) next = { ...next, actualIn: null, actualOut: null }
    } else {
      next = measure(next, shift, Date.now())
    }
    const { employeeName: _n, department: _d, ...stored } = next
    db.people.attendance[next.id] = stored
    audit(actor, 'updated', 'attendance', { id: next.id, label: `${e.name} · ${date}` }, [
      ...diff(current, next, ['actualIn', 'actualOut', 'status']),
      { field: 'reason', before: null, after: body.reason.trim() },
    ])
    persist()
    return HttpResponse.json(next)
  }),

  /** Clock in/out from the PIN screen (before login). */
  http.post(api('/hr/clock'), async ({ request }) => {
    await simulate('auth')
    const body = (await request.json()) as { userId: string; pin: string }
    const user = db.users.find((u) => u.id === body.userId)
    if (!user || user.status !== 'active') return fail(404, 'NOT_FOUND', 'User not found.')
    if (!user.pin || user.pin !== body.pin) return fail(401, 'INVALID_PIN', 'Incorrect PIN.')
    const e = employeeByUser(user.id)
    if (!e) return fail(404, 'NO_EMPLOYEE', 'No employee profile is linked to this user.')
    const { record, action, at } = clock(e, 'pos')
    const result: ClockResult = {
      employeeName: e.name,
      action,
      at,
      lateMinutes: record.lateMinutes,
      workedMinutes: record.workedMinutes,
    }
    return HttpResponse.json(result)
  }),

  http.get(api('/hr/me/check-in'), async ({ request }) => {
    await simulate()
    const user = currentUser(request)
    const e = employeeByUser(user.id)
    const branch = e ? db.branches.find((b) => b.id === e.branchId) : undefined
    const coords = branch ? BRANCH_COORDS[branch.id] : undefined
    const t = today()
    const status: CheckInStatus = {
      employee: e ? { id: e.id, name: e.name, branchId: e.branchId } : null,
      branch:
        branch && coords
          ? { id: branch.id, nameEn: branch.nameEn, nameAr: branch.nameAr, ...coords }
          : null,
      today: e ? (attendanceRange(t, t, [e])[0] ?? null) : null,
      radiusMeters: CHECK_IN_RADIUS,
    }
    return HttpResponse.json(status)
  }),

  http.post(api('/hr/me/check-in'), async ({ request }) => {
    await simulate('write')
    const user = currentUser(request)
    const e = employeeByUser(user.id)
    if (!e) return fail(404, 'NO_EMPLOYEE', 'No employee profile is linked to this user.')
    const body = (await request.json()) as { lat: number; lng: number; accuracy: number }
    const coords = BRANCH_COORDS[e.branchId]
    if (!coords) return fail(422, 'NO_BRANCH_LOCATION', 'Branch location is not set.')
    const distance = metersBetween(coords, body)
    if (distance > CHECK_IN_RADIUS)
      return fail(422, 'OUT_OF_RANGE', 'You are too far from the branch.', undefined, {
        distance,
        radius: CHECK_IN_RADIUS,
      })
    const { record, action, at } = clock(e, 'mobile')
    const result: ClockResult = {
      employeeName: e.name,
      action,
      at,
      lateMinutes: record.lateMinutes,
      workedMinutes: record.workedMinutes,
    }
    return HttpResponse.json(result)
  }),

  /* Leaves */
  http.get(api('/hr/leaves'), async ({ request }) => {
    await simulate()
    const user = requirePermission(request, ['attendance.view', 'employees.view'])
    const url = new URL(request.url)
    const mine = url.searchParams.get('mine') === '1'
    const own = employeeByUser(user.id)
    const items = mine ? db.people.leaves.filter((l) => l.employeeId === own?.id) : db.people.leaves
    return HttpResponse.json(
      applyListQuery(items, url, {
        search: (l) => [l.employeeName, l.note],
        filters: {
          type: { type: 'in', get: (l) => l.type },
          status: { type: 'in', get: (l) => l.status },
          branch: { type: 'in', get: (l) => l.branchId },
          department: { type: 'in', get: (l) => l.department },
          employee: { type: 'in', get: (l) => l.employeeId },
          from: { type: 'dateRange', get: (l) => `${l.from}T12:00:00+04:00` },
        },
        sorters: {
          employeeName: (l) => l.employeeName,
          type: (l) => l.type,
          from: (l) => l.from,
          days: (l) => l.days,
          status: (l) => l.status,
          createdAt: (l) => l.createdAt,
        },
        defaultSort: [{ id: 'createdAt', desc: true }],
      }),
    )
  }),

  http.get(api('/hr/leaves/balances'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['attendance.view', 'employees.view'])
    const url = new URL(request.url)
    const e = findEmployee(url.searchParams.get('employeeId') ?? '')
    return HttpResponse.json(balances(e, url.searchParams.get('year') || today().slice(0, 4)))
  }),

  /** Approved and pending leave overlapping a range (team calendar). */
  http.get(api('/hr/leaves/calendar'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['attendance.view', 'employees.view'])
    const url = new URL(request.url)
    const from = url.searchParams.get('from') || `${monthKey(today())}-01`
    const to = url.searchParams.get('to') || monthDays(monthKey(from)).at(-1)!
    const branchId = url.searchParams.get('branchId')
    return HttpResponse.json(
      leavesOverlapping(from, to).filter((l) => !branchId || l.branchId === branchId),
    )
  }),

  http.post(api('/hr/leaves'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, ['attendance.view', 'attendance.create'])
    const body = (await request.json()) as LeavePayload
    const e = findEmployee(body.employeeId)
    const own = employeeByUser(actor.id)
    const granted = db.roles.find((r) => r.id === actor.roleId)?.permissions ?? []
    if (own?.id !== e.id && !granted.includes('attendance.create'))
      return fail(403, 'FORBIDDEN', 'You can only request leave for yourself.')
    if (body.to < body.from)
      return fail(422, 'VALIDATION', 'End date is before start date.', {
        to: 'validation.dateOrder',
      })
    if (
      db.people.leaves.some(
        (l) =>
          l.employeeId === e.id &&
          ['approved', 'pending'].includes(l.status) &&
          l.from <= body.to &&
          l.to >= body.from,
      )
    )
      return fail(409, 'LEAVE_OVERLAP', 'This overlaps another leave request.', {
        from: 'hr.errors.leaveOverlap',
      })
    const days = leaveDays(body.from, body.to)
    const balance = balances(e, body.from.slice(0, 4)).find((b) => b.type === body.type)
    if (balance?.remaining != null && days > balance.remaining)
      return fail(
        422,
        'LEAVE_BALANCE',
        'Not enough leave balance.',
        { to: 'hr.errors.leaveBalance' },
        { remaining: balance.remaining },
      )
    const leave: LeaveRequest = {
      id: uid('lv'),
      employeeId: e.id,
      employeeName: e.name,
      branchId: e.branchId,
      department: e.department,
      type: body.type,
      from: body.from,
      to: body.to,
      days,
      note: body.note,
      attachmentName: body.attachmentName,
      status: 'pending',
      decidedBy: null,
      decidedAt: null,
      comment: '',
      createdAt: new Date().toISOString(),
    }
    db.people.leaves.unshift(leave)
    db.notifications.unshift({
      id: uid('ntf'),
      kind: 'leaveRequest',
      params: { name: e.name, days, from: body.from },
      createdAt: leave.createdAt,
      read: false,
      link: '/leaves?status=pending',
    })
    audit(actor, 'created', 'attendance', { id: leave.id, label: `Leave · ${e.name}` }, [
      { field: 'type', before: null, after: leave.type },
      { field: 'from', before: null, after: leave.from },
      { field: 'to', before: null, after: leave.to },
    ])
    persist()
    return HttpResponse.json(leave, { status: 201 })
  }),

  http.post(api('/hr/leaves/:id/decision'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'attendance.approve')
    const leave = findLeave(String(params.id))
    if (leave.status !== 'pending')
      return fail(409, 'LEAVE_DECIDED', 'This request was already decided.')
    const body = (await request.json()) as { decision: 'approved' | 'rejected'; comment: string }
    leave.status = body.decision
    leave.comment = body.comment ?? ''
    leave.decidedBy = actorOf(actor)
    leave.decidedAt = new Date().toISOString()
    const e = employeeById(leave.employeeId)
    if (e && body.decision === 'approved' && leave.from <= today() && leave.to >= today())
      e.status = 'onLeave'
    audit(
      actor,
      body.decision === 'approved' ? 'approved' : 'updated',
      'attendance',
      { id: leave.id, label: `Leave · ${leave.employeeName}` },
      [{ field: 'status', before: 'pending', after: body.decision }],
    )
    persist()
    return HttpResponse.json(leave)
  }),

  http.post(api('/hr/leaves/:id/cancel'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, ['attendance.view', 'attendance.approve'])
    const leave = findLeave(String(params.id))
    if (!['pending', 'approved'].includes(leave.status) || leave.to < today())
      return fail(409, 'LEAVE_LOCKED', 'This request can no longer be cancelled.')
    const before = leave.status
    leave.status = 'cancelled'
    const e = employeeById(leave.employeeId)
    if (e?.status === 'onLeave') e.status = 'active'
    audit(
      actor,
      'cancelled',
      'attendance',
      { id: leave.id, label: `Leave · ${leave.employeeName}` },
      [{ field: 'status', before, after: 'cancelled' }],
    )
    persist()
    return HttpResponse.json(leave)
  }),

  /* Payroll */
  http.get(api('/hr/payroll/runs'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'payroll.view')
    return HttpResponse.json(
      applyListQuery(db.people.payrollRuns.map(summaryOf), new URL(request.url), {
        search: (r) => [r.number, r.period],
        filters: {
          status: { type: 'in', get: (r) => r.status },
          branch: { type: 'in', get: (r) => r.branchId ?? 'all' },
        },
        sorters: {
          number: (r) => r.number,
          period: (r) => r.period,
          net: (r) => r.totals.net,
          status: (r) => r.status,
          createdAt: (r) => r.createdAt,
        },
        defaultSort: [{ id: 'period', desc: true }],
      }),
    )
  }),

  http.get(api('/hr/payroll/runs/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'payroll.view')
    return HttpResponse.json(findRun(String(params.id)))
  }),

  http.post(api('/hr/payroll/runs'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'payroll.create')
    const body = (await request.json()) as { period: string; branchId: string | null }
    if (!/^\d{4}-\d{2}$/.test(body.period) || body.period > monthKey(today()))
      return fail(422, 'VALIDATION', 'Choose a past or current month.', {
        period: 'hr.errors.periodFuture',
      })
    const clash = db.people.payrollRuns.find(
      (r) =>
        r.period === body.period &&
        (r.branchId === null || body.branchId === null || r.branchId === body.branchId),
    )
    if (clash)
      return fail(
        409,
        'RUN_EXISTS',
        `Payroll for ${body.period} already exists (${clash.number}).`,
        { period: 'hr.errors.runExists' },
        { id: clash.id },
      )
    const run = createPayrollRun(body.period, body.branchId, actorOf(actor))
    db.people.payrollRuns.unshift(run)
    audit(actor, 'created', 'payroll', { id: run.id, label: `${run.number} · ${run.period}` }, [
      { field: 'net', before: null, after: run.totals.net },
    ])
    persist()
    return HttpResponse.json(run, { status: 201 })
  }),

  /** Recomputes a draft from current attendance, keeping manual penalties and notes. */
  http.post(api('/hr/payroll/runs/:id/recalculate'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'payroll.edit')
    const run = findRun(String(params.id))
    assertDraft(run)
    const fresh = createPayrollRun(run.period, run.branchId, run.createdBy)
    const previous = new Map(run.lines.map((l) => [l.employeeId, l]))
    run.lines = fresh.lines.map((l) => {
      const p = previous.get(l.employeeId)
      return p
        ? applyLinePatch(l, {
            penalty: p.deductions.penalty,
            other: p.deductions.other,
            note: p.note,
          })
        : l
    })
    run.totals = payrollTotals(run.lines)
    audit(actor, 'updated', 'payroll', { id: run.id, label: run.number }, [
      { field: 'net', before: null, after: run.totals.net },
    ])
    persist()
    return HttpResponse.json(run)
  }),

  http.patch(api('/hr/payroll/runs/:id/lines/:employeeId'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'payroll.edit')
    const run = findRun(String(params.id))
    assertDraft(run)
    const index = run.lines.findIndex((l) => l.employeeId === String(params.employeeId))
    if (index < 0) return fail(404, 'NOT_FOUND', 'Employee is not in this run.')
    const body = (await request.json()) as PayrollLinePatch
    const before = run.lines[index]!
    const after = applyLinePatch(before, body)
    run.lines[index] = after
    run.totals = payrollTotals(run.lines)
    audit(
      actor,
      'adjusted',
      'payroll',
      { id: run.id, label: `${run.number} · ${before.employeeName}` },
      [
        { field: 'penalty', before: before.deductions.penalty, after: after.deductions.penalty },
        { field: 'otherDeduction', before: before.deductions.other, after: after.deductions.other },
        { field: 'net', before: before.net, after: after.net },
      ],
    )
    persist()
    return HttpResponse.json(run)
  }),

  http.post(api('/hr/payroll/runs/:id/approve'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'payroll.approve')
    const run = findRun(String(params.id))
    assertDraft(run)
    run.status = 'approved'
    run.approvedAt = new Date().toISOString()
    run.approvedBy = actorOf(actor)
    audit(actor, 'approved', 'payroll', { id: run.id, label: run.number }, [
      { field: 'status', before: 'draft', after: 'approved' },
    ])
    persist()
    return HttpResponse.json(run)
  }),

  http.post(api('/hr/payroll/runs/:id/pay'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'payroll.approve')
    const run = findRun(String(params.id))
    if (run.status !== 'approved')
      return fail(409, 'RUN_NOT_APPROVED', 'Approve the run before marking it paid.')
    const body = (await request.json()) as { paidFrom: PaidFrom }
    payPayrollRun(run, body.paidFrom === 'cash' ? 'cash' : 'bank')
    audit(actor, 'updated', 'payroll', { id: run.id, label: run.number }, [
      { field: 'status', before: 'approved', after: 'paid' },
      { field: 'paidFrom', before: null, after: run.paidFrom },
    ])
    persist()
    return HttpResponse.json(run)
  }),

  http.delete(api('/hr/payroll/runs/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'payroll.edit')
    const run = findRun(String(params.id))
    assertDraft(run)
    db.people.payrollRuns = db.people.payrollRuns.filter((r) => r.id !== run.id)
    audit(actor, 'deleted', 'payroll', { id: run.id, label: run.number })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  /** Payslip preview for a single employee and month (before a run exists). */
  http.get(api('/hr/payroll/preview'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'payroll.view')
    const url = new URL(request.url)
    const e = findEmployee(url.searchParams.get('employeeId') ?? '')
    const period = url.searchParams.get('period') || monthKey(today())
    const days = monthDays(period)
    const summary = summarize(attendanceRange(days[0]!, days.at(-1)!, [e])).get(e.id)
    return HttpResponse.json(
      calculatePayrollLine({
        employee: e,
        attendance: summary ?? {
          absentDays: 0,
          deductibleLateMinutes: 0,
          lateMinutes: 0,
          overtimeMinutes: 0,
        },
        rules: db.people.rules,
        tips: 0,
        advances: db.people.advances,
        period,
      }),
    )
  }),

  http.get(api('/hr/payroll/advances'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['payroll.view', 'employees.view'])
    return HttpResponse.json(
      [...db.people.advances].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    )
  }),

  http.post(api('/hr/payroll/advances'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'payroll.create')
    const body = (await request.json()) as AdvancePayload
    const e = findEmployee(body.employeeId)
    if (body.startPeriod < monthKey(today()))
      return fail(422, 'VALIDATION', 'Instalments cannot start in a past month.', {
        startPeriod: 'hr.errors.periodPast',
      })
    const advance = {
      id: uid('adv'),
      employeeId: e.id,
      employeeName: e.name,
      type: body.type,
      amount: round2(body.amount),
      instalments: body.instalments,
      instalmentAmount: round2(body.amount / body.instalments),
      startPeriod: body.startPeriod,
      paidInstalments: 0,
      remaining: round2(body.amount),
      status: 'active' as const,
      reason: body.reason,
      createdAt: new Date().toISOString(),
      approvedBy: actorOf(actor),
    }
    db.people.advances.unshift(advance)
    audit(actor, 'created', 'payroll', { id: advance.id, label: `${advance.type} · ${e.name}` }, [
      { field: 'amount', before: null, after: advance.amount },
      { field: 'instalments', before: null, after: advance.instalments },
    ])
    persist()
    return HttpResponse.json(advance, { status: 201 })
  }),

  http.delete(api('/hr/payroll/advances/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'payroll.edit')
    const advance = db.people.advances.find((a) => a.id === String(params.id))
    if (!advance) return fail(404, 'NOT_FOUND', 'Advance not found.')
    if (advance.paidInstalments > 0)
      return fail(409, 'ADVANCE_IN_PROGRESS', 'Instalments were already deducted.')
    db.people.advances = db.people.advances.filter((a) => a.id !== advance.id)
    audit(actor, 'deleted', 'payroll', {
      id: advance.id,
      label: `${advance.type} · ${advance.employeeName}`,
    })
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(api('/hr/performance'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['payroll.view', 'employees.view', 'reports.view'])
    const url = new URL(request.url)
    const t = today()
    return HttpResponse.json(
      staffPerformance(
        url.searchParams.get('from') || `${monthKey(t)}-01`,
        url.searchParams.get('to') || t,
        url.searchParams.get('branchId') || null,
      ),
    )
  }),

  /** Labour cost: planned (schedule) vs. paid (payroll runs) — for dashboards and reports. */
  http.get(api('/hr/labour'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['payroll.view', 'dashboard.view', 'reports.view'])
    const url = new URL(request.url)
    const t = today()
    const from = url.searchParams.get('from') || `${monthKey(t)}-01`
    const to = url.searchParams.get('to') || t
    const branchId = url.searchParams.get('branchId') || null
    const planned = scheduledLabour(from, to, branchId)
    const periods = new Set<string>()
    for (let p = monthKey(from); p <= monthKey(to); p = addMonths(p, 1)) periods.add(p)
    const paid = db.people.payrollRuns
      .filter((r) => r.status === 'paid' && periods.has(r.period))
      .flatMap((r) => r.lines)
      .filter((l) => !branchId || l.branchId === branchId)
    return HttpResponse.json({
      from,
      to,
      branchId,
      scheduledCost: planned.cost,
      scheduledHours: planned.hours,
      forecastSales: planned.forecast,
      labourPercent: planned.forecast ? round2((planned.cost / planned.forecast) * 100) : null,
      paidGross: round2(paid.reduce((s, l) => s + l.gross, 0)),
      paidNet: round2(paid.reduce((s, l) => s + l.net, 0)),
      paidTips: round2(paid.reduce((s, l) => s + l.tips, 0)),
    })
  }),

  /* HR rules (settings) */
  http.get(api('/hr/settings'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['settings.view', 'payroll.view', 'attendance.view'])
    return HttpResponse.json(db.people.rules)
  }),

  http.put(api('/hr/settings'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'settings.edit')
    const body = (await request.json()) as HrRules
    const before = db.people.rules
    db.people.rules = body
    audit(actor, 'updated', 'settings', { id: 'settings_hr', label: 'HR rules' }, [
      ...diff(before, body, [
        'overtimeRate',
        'lateToleranceMinutes',
        'maxWeeklyHours',
        'hoursPerDay',
      ]),
      ...diff(before.gratuity, body.gratuity, [
        'daysFirstFiveYears',
        'daysAfterFiveYears',
        'capYears',
        'minServiceYears',
        'dailyWageBasis',
      ]),
    ])
    persist()
    return HttpResponse.json(body)
  }),
]
