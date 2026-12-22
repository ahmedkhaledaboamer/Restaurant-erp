import { z } from 'zod'

export const EXPENSE_CATEGORIES = [
  'rent',
  'utilities',
  'gas',
  'maintenance',
  'marketing',
  'salaries',
  'cleaning',
  'telecom',
  'supplies',
  'other',
] as const
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

export const EXPENSE_METHODS = ['cash', 'card', 'bankTransfer', 'cheque'] as const
export type ExpenseMethod = (typeof EXPENSE_METHODS)[number]

/** Cash drawer = the branch's cash on hand; bank = the company bank account. */
export const PAID_FROM = ['cashDrawer', 'bank'] as const
export type PaidFrom = (typeof PAID_FROM)[number]

export const expenseSchema = z.object({
  id: z.string(),
  number: z.string(),
  branchId: z.string(),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string(),
  vendor: z.string(),
  /** Before VAT */
  amount: z.number(),
  vatRate: z.number(),
  vat: z.number(),
  total: z.number(),
  method: z.enum(EXPENSE_METHODS),
  paidFrom: z.enum(PAID_FROM),
  /** yyyy-MM-dd */
  date: z.string(),
  /** Downscaled receipt photo (data URL) */
  receipt: z.string().nullable(),
  note: z.string(),
  recurringId: z.string().nullable(),
  createdBy: z.string(),
  createdAt: z.string(),
})
export type Expense = z.infer<typeof expenseSchema>

export interface ExpenseRow extends Expense {
  createdByName: string
}

export const expenseFormSchema = z.object({
  branchId: z.string().min(1, 'validation.required'),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().trim().min(2, 'validation.minChars2').max(120),
  vendor: z.string().trim().max(80),
  /** Entered including or excluding VAT, see `amountIncludesVat` */
  amount: z.coerce.number().positive('validation.positive'),
  amountIncludesVat: z.boolean(),
  vatRate: z.coerce.number().min(0, 'validation.min0').max(100, 'validation.max100'),
  method: z.enum(EXPENSE_METHODS),
  paidFrom: z.enum(PAID_FROM),
  date: z.string().min(1, 'validation.required'),
  receipt: z.string().nullable(),
  note: z.string().trim().max(300),
})
export type ExpenseFormValues = z.input<typeof expenseFormSchema>
export type ExpensePayload = z.output<typeof expenseFormSchema>

export const recurringExpenseSchema = z.object({
  id: z.string(),
  branchId: z.string(),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string(),
  vendor: z.string(),
  amount: z.number(),
  vatRate: z.number(),
  method: z.enum(EXPENSE_METHODS),
  paidFrom: z.enum(PAID_FROM),
  /** Day of the month the expense is booked (1–28) */
  dayOfMonth: z.number().int(),
  active: z.boolean(),
  /** yyyy-MM-dd of the next booking */
  nextDate: z.string(),
  createdAt: z.string(),
})
export type RecurringExpense = z.infer<typeof recurringExpenseSchema>

export const recurringFormSchema = z.object({
  branchId: z.string().min(1, 'validation.required'),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().trim().min(2, 'validation.minChars2').max(120),
  vendor: z.string().trim().max(80),
  amount: z.coerce.number().positive('validation.positive'),
  vatRate: z.coerce.number().min(0, 'validation.min0').max(100, 'validation.max100'),
  method: z.enum(EXPENSE_METHODS),
  paidFrom: z.enum(PAID_FROM),
  dayOfMonth: z.coerce
    .number()
    .int()
    .min(1, 'validation.dayOfMonth')
    .max(28, 'validation.dayOfMonth'),
  active: z.boolean(),
})
export type RecurringFormValues = z.input<typeof recurringFormSchema>
export type RecurringPayload = z.output<typeof recurringFormSchema>

export interface ExpenseSummary {
  period: { from: string; to: string }
  count: number
  amount: number
  vat: number
  total: number
  byCategory: { category: ExpenseCategory; amount: number; count: number; share: number }[]
  byMonth: { month: string; amount: number }[]
  /** Recurring expenses whose next date has passed */
  dueRecurring: number
}

/** Split an entered amount into net + VAT. */
export function splitVat(amount: number, rate: number, includesVat: boolean) {
  const fils = Math.round(amount * 100)
  if (includesVat) {
    const vat = Math.round((fils * rate) / (100 + rate))
    return { amount: (fils - vat) / 100, vat: vat / 100, total: fils / 100 }
  }
  const vat = Math.round((fils * rate) / 100)
  return { amount: fils / 100, vat: vat / 100, total: (fils + vat) / 100 }
}
