/**
 * Phase 5A seed: employees (linked to Phase 1 users), rotas, leaves, advances, CRM extras,
 * reservations, waitlist, loyalty program, promo rules, campaigns and reviews.
 * History-heavy data (schedules, attendance, ~1,500 customers) is derived at read time
 * (see mocks/people) so the saved mock database stays small. Payroll runs are added by
 * `finalizePeople` once the whole database exists.
 */
import type { Customer } from '@/features/customer-account/schemas/customer.schema'
import type { Promo } from '@/features/customer-menu/schemas/menu.schema'
import type { Segment } from '@/features/customers/schemas/crm.schema'
import type {
  Department,
  Employee,
  EmployeeDocument,
  JobTitle,
  Salary,
} from '@/features/employees/schemas/employee.schema'
import type { LeaveRequest, LeaveType } from '@/features/leaves/schemas/leave.schema'
import type { Campaign } from '@/features/marketing/schemas/campaign.schema'
import type { LoyaltySettings, PromoRules } from '@/features/loyalty/schemas/loyalty.schema'
import { DEFAULT_HR_RULES, type Advance } from '@/features/payroll/schemas/payroll.schema'
import type {
  Occasion,
  Reservation,
  ReservationStatus,
  WaitlistEntry,
} from '@/features/reservations/schemas/reservation.schema'
import type { Review, ReviewSource } from '@/features/reviews/schemas/review.schema'
import {
  addDays,
  addMonths,
  DAY_MS,
  dayKey,
  daysBetween,
  monthKey,
  weekdayIndex,
} from '@/features/scheduling/lib/dates'
import type { ShiftTemplate } from '@/features/scheduling/schemas/schedule.schema'
import type { Branch } from '@/features/settings/schemas/settings.schema'
import type { UserRecord } from '../db'
import type { AreaRecord } from '../ops/types'
import type { PeopleDb } from '../people/types'
import { seededRandom } from '../utils'
import { FIRST_NAMES, LAST_NAMES } from './fixtures'
import type { TableRecord } from './storefront'

interface PeopleSeedInput {
  now: number
  branches: Branch[]
  users: UserRecord[]
  customers: Customer[]
  promos: Promo[]
  tables: TableRecord[]
  areas: AreaRecord[]
}

const TEMPLATES: ShiftTemplate[] = [
  {
    id: 'morning',
    nameEn: 'Morning',
    nameAr: 'صباحي',
    segments: [{ start: '07:00', end: '15:00' }],
    color: 'amber',
  },
  {
    id: 'evening',
    nameEn: 'Evening',
    nameAr: 'مسائي',
    segments: [{ start: '15:00', end: '23:00' }],
    color: 'violet',
  },
  {
    id: 'split',
    nameEn: 'Split',
    nameAr: 'مقسّم',
    segments: [
      { start: '11:00', end: '15:00' },
      { start: '18:00', end: '22:00' },
    ],
    color: 'sky',
  },
  {
    id: 'office',
    nameEn: 'Office',
    nameAr: 'مكتبي',
    segments: [{ start: '09:00', end: '17:00' }],
    color: 'emerald',
  },
]

const SALARY: Record<JobTitle, Salary> = {
  generalManager: { basic: 18000, housing: 6000, transport: 1500, food: 0, other: 1000 },
  branchManager: { basic: 11000, housing: 3500, transport: 1000, food: 0, other: 500 },
  accountant: { basic: 8000, housing: 2500, transport: 800, food: 0, other: 0 },
  hrOfficer: { basic: 7000, housing: 2200, transport: 800, food: 0, other: 0 },
  storekeeper: { basic: 3800, housing: 1200, transport: 500, food: 300, other: 0 },
  headChef: { basic: 9000, housing: 3000, transport: 800, food: 0, other: 500 },
  sousChef: { basic: 6000, housing: 1800, transport: 600, food: 300, other: 0 },
  lineCook: { basic: 2800, housing: 900, transport: 400, food: 300, other: 0 },
  kitchenHelper: { basic: 1500, housing: 500, transport: 300, food: 300, other: 0 },
  steward: { basic: 1400, housing: 500, transport: 300, food: 300, other: 0 },
  restaurantCaptain: { basic: 3500, housing: 1000, transport: 400, food: 300, other: 0 },
  waiter: { basic: 2000, housing: 700, transport: 300, food: 300, other: 0 },
  host: { basic: 2200, housing: 700, transport: 300, food: 300, other: 0 },
  cashier: { basic: 2600, housing: 800, transport: 400, food: 300, other: 0 },
  shiftSupervisor: { basic: 3800, housing: 1200, transport: 500, food: 300, other: 0 },
  driver: { basic: 2200, housing: 600, transport: 800, food: 300, other: 0 },
}

const ROLE_JOB: Record<string, [Department, JobTitle[]]> = {
  role_owner: ['management', ['generalManager']],
  role_manager: ['management', ['branchManager']],
  role_accountant: ['management', ['accountant']],
  role_storekeeper: ['management', ['storekeeper']],
  role_kitchen: ['kitchen', ['sousChef', 'lineCook', 'lineCook']],
  role_waiter: ['service', ['waiter', 'waiter', 'restaurantCaptain', 'host']],
  role_cashier: ['cashier', ['cashier']],
  role_supervisor: ['cashier', ['shiftSupervisor']],
  role_driver: ['delivery', ['driver']],
}

const NATIONALITY_WEIGHTS: [string, number][] = [
  ['IN', 9],
  ['PH', 7],
  ['PK', 4],
  ['EG', 3],
  ['NP', 3],
  ['JO', 2],
  ['LB', 2],
  ['LK', 2],
  ['BD', 1],
  ['KE', 1],
  ['GB', 1],
  ['AE', 1],
]

const BANKS: [string, string][] = [
  ['Emirates NBD', '026'],
  ['ADCB', '030'],
  ['FAB', '035'],
  ['Mashreq', '033'],
  ['Dubai Islamic Bank', '024'],
  ['RAKBANK', '040'],
]

const FEMALE = /^(Maria|Sara|Layla|Fatima|Aisha|Noor|Mariam|Hessa|Priya|Grace|Ana|Joy|Reem|Amna)/

export function createPeople(input: PeopleSeedInput): PeopleDb {
  const { now, branches, users } = input
  const rng = seededRandom('people-seed-v1')
  const int = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1))
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)]!
  const weighted = <T>(list: [T, number][]) => {
    const total = list.reduce((s, [, w]) => s + w, 0)
    let r = rng() * total
    for (const [v, w] of list) if ((r -= w) <= 0) return v
    return list[0]![0]
  }
  const today = dayKey(now)
  const iso = (ms: number) => new Date(ms).toISOString()
  const inDays = (d: number) => addDays(today, d)
  const activeBranches = branches.filter((b) => b.status === 'active')
  const mainBranch = activeBranches.find((b) => b.isMain) ?? activeBranches[0]!
  const managerName = users.find((u) => u.id === 'usr_manager')?.name ?? 'Manager'
  const managerActor = { id: 'usr_manager', name: managerName }

  /* ─── Employees ───────────────────────────────────────────────────── */
  const employees: Employee[] = []
  const demoOrder = [
    'usr_owner',
    'usr_manager',
    'usr_cashier',
    'usr_waiter',
    'usr_kitchen',
    'usr_storekeeper',
    'usr_accountant',
    'usr_driver',
  ]
  const quotas: Record<string, number> = {
    role_waiter: 7,
    role_kitchen: 6,
    role_cashier: 3,
    role_driver: 3,
    role_supervisor: 2,
    role_manager: 1,
  }
  const picked: UserRecord[] = demoOrder
    .map((id) => users.find((u) => u.id === id))
    .filter((u): u is UserRecord => Boolean(u))
  for (const u of users) {
    if (picked.includes(u) || u.status !== 'active') continue
    if ((quotas[u.roleId] ?? 0) <= 0) continue
    quotas[u.roleId]!--
    picked.push(u)
  }

  // A few documents deliberately expire soon so the alerts are visible
  const SPECIAL: Record<number, Partial<Record<EmployeeDocument['type'], number>>> = {
    2: { visa: 12, labourContract: 12 },
    4: { healthCard: 5 },
    6: { visa: 26, labourContract: 26 },
    9: { emiratesId: 9 },
    11: { healthCard: 21 },
    13: { visa: -4, labourContract: -4 },
    17: { emiratesId: 28 },
    20: { visa: 40, labourContract: 40 },
    24: { healthCard: 14 },
  }

  const makeDocs = (nationality: string, index: number): EmployeeDocument[] => {
    const doc = (
      type: EmployeeDocument['type'],
      number: string,
      expiresIn: number,
      issuedAgo: number,
    ): EmployeeDocument => ({
      type,
      number,
      issuedAt: inDays(-issuedAgo),
      expiresAt: inDays(expiresIn),
      fileName: `${type}-${index + 1}.pdf`,
      previewUrl: null,
    })
    const s = SPECIAL[index] ?? {}
    const visaIn = s.visa ?? int(60, 720)
    const docs: EmployeeDocument[] = [
      doc('passport', `P${int(1000000, 9999999)}`, int(400, 3000), int(200, 2500)),
      doc(
        'emiratesId',
        `784-${int(1970, 2001)}-${int(1000000, 9999999)}-${int(1, 9)}`,
        s.emiratesId ?? (nationality === 'AE' ? int(300, 1500) : visaIn),
        int(100, 700),
      ),
      doc('healthCard', `HC${int(100000, 999999)}`, s.healthCard ?? int(45, 700), int(30, 330)),
    ]
    if (nationality !== 'AE') {
      docs.push(
        doc('visa', `201/${int(2023, 2026)}/${int(1000000, 9999999)}`, visaIn, int(100, 700)),
      )
      docs.push(
        doc(
          'labourContract',
          `MOL-${int(10000000, 99999999)}`,
          s.labourContract ?? visaIn,
          int(100, 700),
        ),
      )
    }
    return docs
  }

  const addEmployee = (opts: {
    name: string
    phone: string
    email: string | null
    userId: string | null
    branchId: string
    department: Department
    jobTitle: JobTitle
  }) => {
    const index = employees.length
    const nationality = opts.jobTitle === 'generalManager' ? 'AE' : weighted(NATIONALITY_WEIGHTS)
    const hiredAgo = index === 34 ? 20 : int(130, 2200)
    const [bank, bankCode] = pick(BANKS)
    const salary = { ...SALARY[opts.jobTitle] }
    if (!['generalManager', 'headChef'].includes(opts.jobTitle)) salary.basic += int(0, 6) * 50
    const account = `${String(int(0, 99999)).padStart(5, '0')}${String(int(0, 99999)).padStart(5, '0')}${String(int(0, 999999)).padStart(6, '0')}`
    employees.push({
      id: `emp_${String(index + 1).padStart(3, '0')}`,
      code: `EMP-${1001 + index}`,
      name: opts.name,
      photoUrl: null,
      jobTitle: opts.jobTitle,
      department: opts.department,
      branchId: opts.branchId,
      phone: opts.phone,
      email: opts.email,
      nationality,
      gender: FEMALE.test(opts.name) ? 'female' : rng() < 0.2 ? 'female' : 'male',
      birthDate: inDays(-int(21 * 365, 52 * 365)),
      hireDate: inDays(-hiredAgo),
      status: 'active',
      salary,
      // AE + 2 check digits + 3-digit bank code + 16-digit account = 23 characters
      iban: `AE${String(int(10, 99))}${bankCode}${account}`,
      bankName: bank,
      documents: makeDocs(nationality, index),
      userId: opts.userId,
      annualLeaveDays: 30,
      emergencyContact: {
        name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
        phone: `+97150${int(1000000, 9999999)}`,
      },
      rating: Math.round((3.4 + rng() * 1.6) * 10) / 10,
      createdAt: iso(now - hiredAgo * DAY_MS),
      updatedAt: iso(now - int(1, 60) * DAY_MS),
    })
  }

  for (const u of picked) {
    const [department, jobs] = ROLE_JOB[u.roleId] ?? ['service', ['waiter'] as JobTitle[]]
    const jobTitle: JobTitle = u.id === 'usr_kitchen' ? 'headChef' : pick(jobs)
    const branchId =
      u.branchIds.find((b) => activeBranches.some((x) => x.id === b)) ?? mainBranch.id
    addEmployee({
      name: u.name,
      phone: u.phone,
      email: u.email,
      userId: u.id,
      branchId: u.id === 'usr_owner' ? mainBranch.id : branchId,
      department,
      jobTitle,
    })
  }
  // Staff without a system login (they only clock in with a PIN-less badge / mobile)
  const unlinked: [Department, JobTitle][] = [
    ['kitchen', 'kitchenHelper'],
    ['kitchen', 'kitchenHelper'],
    ['kitchen', 'steward'],
    ['kitchen', 'steward'],
    ['service', 'host'],
    ['management', 'hrOfficer'],
  ]
  for (const [department, jobTitle] of unlinked) {
    if (employees.length >= 35) break
    addEmployee({
      name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
      phone: `+97155${int(1000000, 9999999)}`,
      email: null,
      userId: null,
      branchId: jobTitle === 'hrOfficer' ? mainBranch.id : pick(activeBranches).id,
      department,
      jobTitle,
    })
  }

  /* ─── Rotas (template per weekday, Mon → Sun) ─────────────────────── */
  const patterns: Record<string, (string | null)[]> = {}
  employees.forEach((e, i) => {
    const sixDays = i % 5 === 0 && e.department !== 'management'
    const first = (i * 3) % 7
    const off = new Set(sixDays ? [first] : [first, (first + 1) % 7])
    const template =
      e.department === 'management'
        ? 'office'
        : e.department === 'kitchen'
          ? i % 2
            ? 'evening'
            : 'morning'
          : e.department === 'delivery'
            ? i % 2
              ? 'split'
              : 'evening'
            : (['morning', 'evening', 'split'] as const)[i % 3]!
    patterns[e.id] = Array.from({ length: 7 }, (_, d) => (off.has(d) ? null : template))
  })

  /* ─── Leaves ──────────────────────────────────────────────────────── */
  const leaves: LeaveRequest[] = []
  const addLeave = (
    emp: Employee,
    type: LeaveType,
    from: string,
    days: number,
    status: LeaveRequest['status'],
    note = '',
  ) => {
    const createdAt = Math.min(
      now - 3_600_000,
      Date.parse(`${from}T08:00:00+04:00`) - int(3, 20) * DAY_MS,
    )
    leaves.push({
      id: `lv_${String(leaves.length + 1).padStart(3, '0')}`,
      employeeId: emp.id,
      employeeName: emp.name,
      branchId: emp.branchId,
      department: emp.department,
      type,
      from,
      to: addDays(from, days - 1),
      days,
      note,
      attachmentName: type === 'sick' ? 'medical-certificate.pdf' : null,
      status,
      decidedBy: status === 'pending' || status === 'cancelled' ? null : managerActor,
      decidedAt:
        status === 'pending' || status === 'cancelled'
          ? null
          : iso(Math.min(now, createdAt + int(1, 3) * DAY_MS)),
      comment: status === 'rejected' ? 'Peak weekend — please pick other dates.' : '',
      createdAt: iso(createdAt),
    })
  }
  employees.forEach((emp, i) => {
    if (i % 3 === 0 && i !== 6)
      addLeave(emp, 'annual', inDays(-int(20, 85)), int(5, 12), 'approved', 'Family visit')
    if (i % 4 === 1) addLeave(emp, 'sick', inDays(-int(3, 80)), int(1, 2), 'approved', 'Flu')
    if (i % 11 === 5)
      addLeave(emp, 'emergency', inDays(-int(10, 60)), int(1, 3), 'approved', 'Family emergency')
  })
  const at = (i: number) => employees[i % employees.length]!
  addLeave(at(6), 'annual', inDays(-2), 10, 'approved', 'Home leave') // on leave today
  addLeave(at(10), 'annual', inDays(6), 7, 'pending', 'Wedding in the family')
  addLeave(at(15), 'annual', inDays(12), 14, 'pending', 'Annual home leave')
  addLeave(at(19), 'sick', inDays(0), 1, 'pending', 'Doctor appointment')
  addLeave(at(22), 'unpaid', inDays(20), 5, 'pending', 'Personal matters')
  addLeave(at(26), 'emergency', inDays(2), 2, 'pending', '')
  addLeave(at(3), 'annual', inDays(30), 10, 'approved', 'Booked tickets')
  addLeave(at(12), 'annual', inDays(4), 5, 'rejected', 'Short trip')
  addLeave(at(28), 'unpaid', inDays(-40), 3, 'rejected', '')
  addLeave(at(30), 'annual', inDays(15), 4, 'cancelled', '')
  at(6).status = 'onLeave'

  /* ─── Advances & loans ────────────────────────────────────────────── */
  const thisMonth = monthKey(today)
  const advances: Advance[] = []
  const addAdvance = (
    emp: Employee,
    type: Advance['type'],
    amount: number,
    instalments: number,
    startOffset: number,
    reason: string,
  ) => {
    advances.push({
      id: `adv_${String(advances.length + 1).padStart(3, '0')}`,
      employeeId: emp.id,
      employeeName: emp.name,
      type,
      amount,
      instalments,
      instalmentAmount: Math.round((amount / instalments) * 100) / 100,
      startPeriod: addMonths(thisMonth, startOffset),
      paidInstalments: 0,
      remaining: amount,
      status: 'active',
      reason,
      createdAt: iso(Date.parse(`${addMonths(thisMonth, startOffset - 1)}-10T10:00:00+04:00`)),
      approvedBy: managerActor,
    })
  }
  addAdvance(at(5), 'loan', 3000, 6, -3, 'Family medical bills')
  addAdvance(at(8), 'advance', 1000, 2, -1, 'School fees')
  addAdvance(at(14), 'loan', 6000, 12, -2, 'Car purchase')
  addAdvance(at(18), 'advance', 800, 1, 0, 'Rent deposit')
  addAdvance(at(23), 'advance', 1200, 2, -4, 'Travel')
  addAdvance(at(27), 'loan', 2400, 4, 1, 'Wedding')

  /* ─── Loyalty program & promo rules ───────────────────────────────── */
  const loyalty: LoyaltySettings = {
    enabled: true,
    pointsPerAed: 1,
    pointsPerAedRedeemed: 10,
    expiryMonths: 12,
    welcomePoints: 100,
    tiers: [
      {
        key: 'silver',
        threshold: 0,
        multiplier: 1,
        benefitsEn: '1 point per AED 1 · birthday dessert',
        benefitsAr: 'نقطة لكل 1 د.إ · حلوى في عيد ميلادك',
      },
      {
        key: 'gold',
        threshold: 1000,
        multiplier: 1,
        benefitsEn: 'Gold-only codes · priority reservations · free delivery over AED 100',
        benefitsAr: 'أكواد حصرية للذهبي · أولوية في الحجوزات · توصيل مجاني فوق 100 د.إ',
      },
    ],
  }
  const promoRules: Record<string, PromoRules> = {}
  for (const p of input.promos) {
    promoRules[p.code] = {
      active: true,
      startsAt: null,
      maxUses: p.code === 'FAMILY25' ? 500 : null,
      perCustomerLimit: p.code === 'WELCOME10' ? 1 : null,
      channels: p.code === 'DINEIN15' ? ['web', 'pos'] : ['web', 'app', 'pos'],
      createdAt: iso(now - int(30, 200) * DAY_MS),
    }
  }

  /* ─── Segments ────────────────────────────────────────────────────── */
  const segment = (
    id: string,
    nameEn: string,
    nameAr: string,
    filters: Record<string, string>,
  ): Segment => ({ id, nameEn, nameAr, filters, isSystem: true, createdAt: iso(now - 90 * DAY_MS) })
  const segments: Segment[] = [
    segment('seg_inactive30', 'Not visited in 30 days', 'لم يزوروا منذ 30 يومًا', {
      inactiveDays: '30',
    }),
    segment('seg_big_spenders', 'Spent over AED 1,000', 'أنفقوا أكثر من 1,000 د.إ', {
      spentMin: '1000',
    }),
    segment('seg_vip', 'VIP guests', 'ضيوف VIP', { tags: 'vip' }),
    segment('seg_birthday', 'Birthdays this month', 'أعياد ميلاد هذا الشهر', {
      birthdayMonth: 'current',
    }),
    segment('seg_gold', 'Gold members', 'الأعضاء الذهبيون', { tier: 'gold' }),
    segment('seg_one_time', 'One-time visitors', 'زاروا مرة واحدة', {
      visitsMin: '1',
      visitsMax: '1',
    }),
    segment('seg_at_risk', 'At risk', 'معرّضون للفقدان', { tags: 'atRisk' }),
  ]

  /* ─── Reservations & waitlist ─────────────────────────────────────── */
  const reservations: Reservation[] = []
  let reservationNo = 10240
  const occasions: [Occasion, number][] = [
    ['none', 14],
    ['birthday', 3],
    ['anniversary', 2],
    ['business', 2],
    ['date', 2],
  ]
  for (const branch of activeBranches.slice(0, 2)) {
    const tables = input.tables.filter((t) => t.branchId === branch.id)
    if (!tables.length) continue
    const booked = new Map<string, [number, number][]>()
    for (const date of daysBetween(inDays(-7), inDays(10))) {
      const weekend = [4, 5].includes(weekdayIndex(date))
      const count = (branch.id === mainBranch.id ? 6 : 3) + (weekend ? 3 : 0) + int(-1, 2)
      for (let k = 0; k < count; k++) {
        const partySize = weighted<number>([
          [2, 8],
          [3, 3],
          [4, 6],
          [5, 2],
          [6, 3],
          [8, 1],
        ])
        const minutes = 12 * 60 + int(0, 21) * 30 // 12:00 → 22:30
        const duration = partySize >= 6 ? 120 : 90
        const table = tables
          .filter((t) => t.seats >= partySize)
          .sort((a, b) => a.seats - b.seats)
          .find((t) =>
            (booked.get(`${t.id}:${date}`) ?? []).every(
              ([s, d]) => minutes + duration <= s || minutes >= s + d,
            ),
          )
        if (!table) continue
        const slots = booked.get(`${table.id}:${date}`) ?? []
        slots.push([minutes, duration])
        booked.set(`${table.id}:${date}`, slots)
        const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
        const startMs = Date.parse(`${date}T${time}:00+04:00`)
        let status: ReservationStatus
        if (startMs + duration * 60_000 < now) {
          const r = rng()
          status = r < 0.8 ? 'completed' : r < 0.88 ? 'noShow' : 'cancelled'
        } else if (startMs < now) status = 'seated'
        else status = rng() < 0.7 ? 'confirmed' : 'pending'
        const occasion = weighted(occasions)
        reservations.push({
          id: `rsv_${reservationNo}`,
          code: `RSV-${reservationNo++}`,
          branchId: branch.id,
          customerId: rng() < 0.35 ? `crm_${String(int(1, 1400)).padStart(4, '0')}` : null,
          name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
          phone: `+9715${pick(['0', '2', '5', '6'])}${int(1000000, 9999999)}`,
          partySize,
          date,
          time,
          durationMinutes: duration,
          tableIds: [table.id],
          tableNumbers: [table.number],
          areaId: table.areaId,
          occasion,
          notes:
            occasion === 'birthday'
              ? 'Birthday cake at dessert'
              : rng() < 0.1
                ? 'High chair needed'
                : '',
          status,
          deposit:
            partySize >= 8
              ? { amount: 200, status: status === 'cancelled' ? 'refunded' : 'paid' }
              : { amount: 0, status: 'none' },
          source: weighted<Reservation['source']>([
            ['phone', 5],
            ['web', 4],
            ['app', 2],
            ['walkIn', 1],
          ]),
          messages:
            status === 'confirmed' || status === 'completed'
              ? [
                  {
                    channel: 'whatsapp',
                    template: 'confirmation',
                    at: iso(Math.min(now, startMs - int(1, 4) * DAY_MS)),
                    by: 'System',
                  },
                ]
              : [],
          createdAt: iso(Math.min(now, startMs - int(1, 9) * DAY_MS)),
          updatedAt: iso(Math.min(now, startMs - int(0, 1) * DAY_MS)),
        })
      }
    }
  }
  const waitlist: WaitlistEntry[] = [
    {
      id: 'wl_1',
      branchId: mainBranch.id,
      name: 'Hamdan Al Falasi',
      phone: '+971501239876',
      partySize: 4,
      quotedMinutes: 20,
      addedAt: iso(now - 12 * 60_000),
      status: 'waiting',
      notes: 'Terrace if possible',
    },
    {
      id: 'wl_2',
      branchId: mainBranch.id,
      name: 'Grace Lim',
      phone: '+971552224466',
      partySize: 2,
      quotedMinutes: 10,
      addedAt: iso(now - 5 * 60_000),
      status: 'waiting',
      notes: '',
    },
    {
      id: 'wl_3',
      branchId: mainBranch.id,
      name: 'Yousef Kamal',
      phone: '+971567771234',
      partySize: 6,
      quotedMinutes: 35,
      addedAt: iso(now - 25 * 60_000),
      status: 'waiting',
      notes: 'Birthday',
    },
  ]

  /* ─── Campaigns ───────────────────────────────────────────────────── */
  const owner = { id: 'usr_owner', name: users.find((u) => u.id === 'usr_owner')?.name ?? 'Owner' }
  const campaign = (
    id: string,
    name: string,
    channel: Campaign['channel'],
    segmentId: string | null,
    filters: Record<string, string>,
    daysAgo: number,
    status: Campaign['status'],
    audience: number,
    promoCode: string | null,
    en: string,
    ar: string,
  ): Campaign => {
    const sent = status === 'sent' ? Math.round(audience * 0.98) : 0
    const delivered = Math.round(sent * (channel === 'email' ? 0.95 : 0.97))
    const opened = Math.round(
      delivered * (channel === 'email' ? 0.31 : channel === 'whatsapp' ? 0.78 : 0.45),
    )
    return {
      id,
      name,
      segmentId,
      filters,
      channel,
      subject: channel === 'email' ? name : '',
      templateEn: en,
      templateAr: ar,
      promoCode,
      status,
      scheduledFor: status === 'scheduled' ? iso(now + 2 * DAY_MS) : null,
      sentAt: status === 'sent' ? iso(now - daysAgo * DAY_MS) : null,
      stats: {
        audience,
        sent,
        delivered,
        opened,
        clicked: Math.round(opened * 0.22),
        failed: sent - delivered,
      },
      createdAt: iso(now - (daysAgo + 2) * DAY_MS),
      createdBy: owner,
    }
  }
  const campaigns: Campaign[] = [
    campaign(
      'cmp_1',
      'We miss you',
      'whatsapp',
      'seg_inactive30',
      { inactiveDays: '30' },
      52,
      'sent',
      412,
      'WELCOME10',
      'Hi {{name}}, we miss you at Apex Aora! Enjoy 10% off with code {{code}} this week.',
      'مرحبًا {{name}}، اشتقنا لك في أبكس أورا! استمتع بخصم 10٪ مع الكود {{code}} هذا الأسبوع.',
    ),
    campaign(
      'cmp_2',
      'Gold members weekend',
      'sms',
      'seg_gold',
      { tier: 'gold' },
      38,
      'sent',
      86,
      'GOLD20',
      '{{name}}, as a Gold member you get 20% off this weekend with {{code}}.',
      '{{name}}، بصفتك عضوًا ذهبيًا لك خصم 20٪ هذا الأسبوع مع {{code}}.',
    ),
    campaign(
      'cmp_3',
      'New breakfast menu',
      'email',
      null,
      {},
      24,
      'sent',
      1180,
      null,
      'Hello {{name}}, our new all-day breakfast is here. You have {{points}} points waiting!',
      'أهلًا {{name}}، وصل فطورنا الجديد طوال اليوم. لديك {{points}} نقطة بانتظارك!',
    ),
    campaign(
      'cmp_4',
      'Birthday treat',
      'whatsapp',
      'seg_birthday',
      { birthdayMonth: 'current' },
      9,
      'sent',
      104,
      'FAMILY25',
      'Happy birthday {{name}}! Your dessert is on us this month.',
      'عيد ميلاد سعيد يا {{name}}! الحلوى علينا هذا الشهر.',
    ),
    campaign(
      'cmp_5',
      'Big spenders thank-you',
      'email',
      'seg_big_spenders',
      { spentMin: '1000' },
      3,
      'sent',
      268,
      null,
      'Thank you {{name}} for being one of our best guests. Enjoy a free dessert on your next visit.',
      'شكرًا {{name}} لأنك من أفضل ضيوفنا. استمتع بحلوى مجانية في زيارتك القادمة.',
    ),
    campaign(
      'cmp_6',
      'Iftar menu preview',
      'whatsapp',
      null,
      {},
      0,
      'scheduled',
      1240,
      null,
      'Hi {{name}}, our iftar menu is coming soon. Reserve your table early!',
      'مرحبًا {{name}}، قائمة الإفطار قادمة قريبًا. احجز طاولتك مبكرًا!',
    ),
    campaign(
      'cmp_7',
      'One-timers comeback',
      'sms',
      'seg_one_time',
      { visitsMin: '1', visitsMax: '1' },
      0,
      'draft',
      0,
      'APEX5',
      '{{name}}, come back and save AED 5 with {{code}}.',
      '{{name}}، عد إلينا ووفّر 5 د.إ مع {{code}}.',
    ),
  ]

  /* ─── Reviews from other channels ─────────────────────────────────── */
  const COMMENTS: Record<number, [string, string][]> = {
    5: [
      ['Amazing mixed grill and super friendly staff!', 'مشاوي رائعة وطاقم ودود جدًا!'],
      ['Best breakfast in Downtown, will come again.', 'أفضل فطور في وسط المدينة، سأعود مجددًا.'],
      ['Fast delivery and the food was still hot.', 'توصيل سريع والطعام وصل ساخنًا.'],
      ['', ''],
    ],
    4: [
      ['Great food, a bit slow at peak time.', 'طعام رائع لكن الخدمة بطيئة قليلًا وقت الذروة.'],
      ['Lovely terrace, portions could be bigger.', 'التراس جميل، والحصص قد تكون أكبر.'],
      ['', ''],
    ],
    3: [
      ['Food was fine but the order was missing a drink.', 'الطعام جيد لكن الطلب كان ينقصه مشروب.'],
      ['Average burger, good fries.', 'برجر عادي وبطاطس جيدة.'],
    ],
    2: [
      ['Delivery took over an hour.', 'التوصيل استغرق أكثر من ساعة.'],
      ['Steak was overcooked.', 'الستيك كان مطهوًا أكثر من اللازم.'],
    ],
    1: [
      ['Cold food and no reply from the restaurant.', 'الطعام بارد ولا رد من المطعم.'],
      ['Wrong order delivered.', 'تم توصيل طلب خاطئ.'],
    ],
  }
  const reviews: Review[] = []
  for (let i = 0; i < 140; i++) {
    const rating = weighted<number>([
      [5, 50],
      [4, 28],
      [3, 12],
      [2, 6],
      [1, 4],
    ])
    const source = weighted<ReviewSource>([
      ['google', 45],
      ['talabat', 30],
      ['deliveroo', 25],
    ])
    const [en, ar] = pick(COMMENTS[rating]!)
    const createdAt = now - int(0, 89) * DAY_MS - int(1, 12) * 3_600_000
    const replied = rating <= 3 ? rng() < 0.55 : rng() < 0.2
    reviews.push({
      id: `rev_ext_${String(i + 1).padStart(3, '0')}`,
      source,
      orderId: null,
      orderNumber: null,
      customerId: rng() < 0.4 ? `crm_${String(int(1, 1400)).padStart(4, '0')}` : null,
      customerName: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES).charAt(0)}.`,
      branchId: pick(activeBranches).id,
      rating,
      food: null,
      service: null,
      comment: rng() < 0.35 ? ar : en,
      createdAt: iso(createdAt),
      reply: replied
        ? {
            text:
              rating <= 3
                ? 'Sorry about this — we have shared it with the team. Please call us so we can make it right.'
                : 'Thank you so much! See you again soon.',
            by: managerName,
            at: iso(Math.min(now, createdAt + int(2, 30) * 3_600_000)),
          }
        : null,
      resolved: replied && rating <= 3,
      resolvedAt: replied && rating <= 3 ? iso(Math.min(now, createdAt + 2 * DAY_MS)) : null,
    })
  }

  return {
    seededAt: now,
    rules: structuredClone(DEFAULT_HR_RULES),
    templates: TEMPLATES,
    employees,
    patterns,
    scheduleWeeks: {},
    attendance: {},
    leaves,
    advances,
    payrollRuns: [],
    crm: {
      generatedCount: Math.max(0, 1500 - input.customers.length),
      overrides: {},
      created: [],
      segments,
    },
    reservations,
    waitlist,
    nextReservationNumber: reservationNo,
    loyalty,
    promoRules,
    campaigns,
    reviews,
    reviewState: {},
    notifiedDocs: [],
  }
}
