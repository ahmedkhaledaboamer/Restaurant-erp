import { z } from 'zod'

export const LEAVE_TYPES = ['annual', 'sick', 'unpaid', 'emergency'] as const
export type LeaveType = (typeof LEAVE_TYPES)[number]

export const LEAVE_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const
export type LeaveStatus = (typeof LEAVE_STATUSES)[number]

export interface LeaveRequest {
  id: string
  employeeId: string
  employeeName: string
  branchId: string
  department: string
  type: LeaveType
  from: string
  to: string
  days: number
  note: string
  attachmentName: string | null
  status: LeaveStatus
  decidedBy: { id: string; name: string } | null
  decidedAt: string | null
  comment: string
  createdAt: string
}

export interface LeaveBalance {
  type: LeaveType
  /** null = no limit (unpaid) */
  entitlement: number | null
  used: number
  pending: number
  remaining: number | null
}

export const leaveFormSchema = z
  .object({
    employeeId: z.string().min(1, 'validation.required'),
    type: z.enum(LEAVE_TYPES),
    from: z.string().min(1, 'validation.required'),
    to: z.string().min(1, 'validation.required'),
    note: z.string().max(300),
    attachmentName: z.string().nullable(),
  })
  .refine((v) => !v.from || !v.to || v.to >= v.from, {
    path: ['to'],
    message: 'validation.dateOrder',
  })
export type LeaveFormValues = z.input<typeof leaveFormSchema>
export type LeavePayload = z.output<typeof leaveFormSchema>
