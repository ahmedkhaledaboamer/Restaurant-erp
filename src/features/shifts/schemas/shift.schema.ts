import { z } from 'zod'
import type { PosOrderType } from '@/features/orders/schemas/order.schema'

/** UAE dirham notes and coins, largest first (0.5 and 0.25 are the 50 and 25 fils coins). */
export const NOTES = [1000, 500, 200, 100, 50, 20, 10, 5] as const
export const COINS = [1, 0.5, 0.25] as const
export const DENOMINATIONS = [...NOTES, ...COINS] as const

/** denomination (as a string, e.g. "0.5") → how many */
export const cashCountSchema = z.record(z.string(), z.number().int().min(0).max(9999))
export type CashCount = z.infer<typeof cashCountSchema>

export const countTotal = (count: CashCount) =>
  Math.round(
    Object.entries(count).reduce((sum, [d, n]) => sum + Math.round(Number(d) * 100) * n, 0),
  ) / 100

const actorSchema = z.object({ id: z.string(), name: z.string() })

export const cashMovementSchema = z.object({
  id: z.string(),
  type: z.enum(['in', 'out']),
  amount: z.number().positive(),
  reason: z.string(),
  at: z.string(),
  by: actorSchema,
  approvedBy: actorSchema.nullable(),
})
export type CashMovement = z.infer<typeof cashMovementSchema>

export const shiftSchema = z.object({
  id: z.string(),
  number: z.string(),
  branchId: z.string(),
  cashier: actorSchema,
  status: z.enum(['open', 'closed']),
  openedAt: z.string(),
  closedAt: z.string().nullable(),
  openingCash: z.number(),
  openingCount: cashCountSchema,
  closingCount: cashCountSchema.nullable(),
  countedCash: z.number().nullable(),
  expectedCash: z.number().nullable(),
  difference: z.number().nullable(),
  closedBy: actorSchema.nullable(),
  approvedBy: actorSchema.nullable(),
  note: z.string(),
  movements: z.array(cashMovementSchema),
})
export type Shift = z.infer<typeof shiftSchema>

/** Opening a shift with a larger difference than this (AED) needs a manager PIN to close. */
export const DEFAULT_DIFFERENCE_THRESHOLD = 20

export const CASH_OUT_REASONS = ['supplier', 'petty', 'tipsPayout', 'bankDrop', 'other'] as const
export const CASH_IN_REASONS = ['float', 'change', 'other'] as const

export interface MethodTotals {
  cash: number
  card: number
  online: number
}

export interface ShiftReport {
  kind: 'X' | 'Z'
  shift: Shift
  generatedAt: string
  ordersCount: number
  guests: number
  averageTicket: number
  grossSales: number
  discounts: number
  serviceCharge: number
  deliveryFees: number
  vat: number
  /** Everything collected against bills in this shift (all methods, tips excluded) */
  collected: number
  byMethod: MethodTotals
  byType: Record<PosOrderType, { count: number; amount: number }>
  tips: MethodTotals & { total: number }
  voids: { count: number; amount: number }
  refunds: { count: number; amount: number; cash: number }
  cancelled: { count: number }
  cash: {
    opening: number
    sales: number
    tips: number
    refunds: number
    cashIn: number
    cashOut: number
    expected: number
    counted: number | null
    /** counted − expected: negative = shortage, positive = over */
    difference: number | null
  }
}

export interface OpenShiftRequest {
  pin: string
  openingCount: CashCount
}

export interface CloseShiftRequest {
  closingCount: CashCount
  note: string
  approvalId: string | null
}

export interface CashMovementRequest {
  type: 'in' | 'out'
  amount: number
  reason: string
  approvalId: string | null
}
