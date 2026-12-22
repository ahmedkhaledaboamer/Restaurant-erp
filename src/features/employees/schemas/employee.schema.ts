import { z } from 'zod'

export const DEPARTMENTS = ['kitchen', 'service', 'cashier', 'delivery', 'management'] as const
export type Department = (typeof DEPARTMENTS)[number]

export const JOB_TITLES = {
  kitchen: ['headChef', 'sousChef', 'lineCook', 'kitchenHelper', 'steward'],
  service: ['restaurantCaptain', 'waiter', 'host'],
  cashier: ['cashier', 'shiftSupervisor'],
  delivery: ['driver'],
  management: ['generalManager', 'branchManager', 'accountant', 'hrOfficer', 'storekeeper'],
} as const satisfies Record<Department, readonly string[]>
export type JobTitle = (typeof JOB_TITLES)[Department][number]
export const ALL_JOB_TITLES = Object.values(JOB_TITLES).flat() as JobTitle[]

export const EMPLOYEE_STATUSES = ['active', 'onLeave', 'suspended', 'terminated'] as const
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number]

export const DOCUMENT_TYPES = [
  'passport',
  'emiratesId',
  'visa',
  'healthCard',
  'labourContract',
] as const
export type DocumentType = (typeof DOCUMENT_TYPES)[number]
/** Documents that trigger expiry alerts at 30 / 15 / 7 days */
export const ALERT_DOCUMENTS: DocumentType[] = ['visa', 'emiratesId', 'healthCard']
export const EXPIRY_THRESHOLDS = [30, 15, 7] as const

export const NATIONALITIES = [
  'AE',
  'IN',
  'PK',
  'PH',
  'EG',
  'JO',
  'LB',
  'NP',
  'LK',
  'BD',
  'GB',
  'KE',
] as const

export interface EmployeeDocument {
  type: DocumentType
  number: string
  issuedAt: string | null
  expiresAt: string | null
  /** Uploaded file (mock: name + small preview data URL) */
  fileName: string | null
  previewUrl: string | null
}

export interface Salary {
  basic: number
  housing: number
  transport: number
  food: number
  other: number
}

export interface Employee {
  id: string
  code: string
  name: string
  photoUrl: string | null
  jobTitle: JobTitle
  department: Department
  branchId: string
  phone: string
  email: string | null
  nationality: string
  gender: 'male' | 'female'
  birthDate: string | null
  hireDate: string
  status: EmployeeStatus
  salary: Salary
  iban: string
  bankName: string
  documents: EmployeeDocument[]
  /** Linked system user (Phase 1), if any */
  userId: string | null
  /** Annual leave entitlement (days / year) */
  annualLeaveDays: number
  emergencyContact: { name: string; phone: string } | null
  rating: number | null
  createdAt: string
  updatedAt: string
}

/** List row: the employee plus computed document alerts */
export interface EmployeeRow extends Employee {
  /** Days until the nearest alert document expires (negative = expired) */
  nearestExpiryDays: number | null
  nearestExpiryType: DocumentType | null
  visaExpiresAt: string | null
  healthCardExpiresAt: string | null
  monthlyGross: number
  userName: string | null
}

export interface ExpiringDocument {
  employeeId: string
  employeeName: string
  branchId: string
  type: DocumentType
  expiresAt: string
  daysLeft: number
}

export const salaryTotal = (s: Salary) => s.basic + s.housing + s.transport + s.food + s.other

const money = z.coerce.number({ invalid_type_error: 'validation.number' }).min(0)

export const employeeFormSchema = z.object({
  name: z.string().trim().min(2, 'validation.minChars2').max(80),
  jobTitle: z.enum(ALL_JOB_TITLES as [JobTitle, ...JobTitle[]]),
  department: z.enum(DEPARTMENTS),
  branchId: z.string().min(1, 'validation.required'),
  phone: z
    .string()
    .transform((v) =>
      v
        .replace(/[\s-]/g, '')
        .replace(/^0/, '')
        .replace(/^\+?971/, ''),
    )
    .refine((v) => /^5\d{8}$/.test(v), 'validation.uaeMobile'),
  email: z.string().trim().email('validation.email').or(z.literal('')),
  nationality: z.string().min(2, 'validation.required'),
  gender: z.enum(['male', 'female']),
  birthDate: z.string().or(z.literal('')),
  hireDate: z.string().min(1, 'validation.required'),
  status: z.enum(EMPLOYEE_STATUSES),
  salary: z.object({
    basic: money,
    housing: money,
    transport: money,
    food: money,
    other: money,
  }),
  iban: z
    .string()
    .transform((v) => v.replace(/\s/g, '').toUpperCase())
    .refine((v) => v === '' || /^AE\d{21}$/.test(v), 'validation.iban'),
  bankName: z.string().max(60),
  userId: z.string().nullable(),
  annualLeaveDays: z.coerce.number().int().min(0).max(60),
})
export type EmployeeFormValues = z.input<typeof employeeFormSchema>
export type EmployeePayload = z.output<typeof employeeFormSchema>

export const documentFormSchema = z.object({
  type: z.enum(DOCUMENT_TYPES),
  number: z.string().trim().min(1, 'validation.required').max(40),
  issuedAt: z.string().or(z.literal('')),
  expiresAt: z.string().or(z.literal('')),
  fileName: z.string().nullable(),
  previewUrl: z.string().nullable(),
})
export type DocumentPayload = z.output<typeof documentFormSchema>

/** Lightweight employee for pickers (GET /hr/employees/options). */
export interface EmployeeOption {
  id: string
  code: string
  name: string
  department: Department
  jobTitle: JobTitle
  branchId: string
  userId: string | null
}
