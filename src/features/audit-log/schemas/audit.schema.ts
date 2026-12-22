import type { ModuleKey } from '@/lib/modules'

export const AUDIT_ACTIONS = [
  'created',
  'updated',
  'deleted',
  'voided',
  'refunded',
  'approved',
  'login',
  'logout',
  'loginFailed',
  'exported',
  'discounted',
  'cancelled',
  'opened',
  'closed',
  'cashIn',
  'cashOut',
  'adjusted',
  'received',
  'sent',
  'imported',
] as const
export type AuditAction = (typeof AUDIT_ACTIONS)[number]

/** Audit entries cover every module plus authentication events. */
export type AuditModule = ModuleKey | 'auth'

export type AuditValue = string | number | boolean | null | string[]

export interface AuditChange {
  field: string
  before: AuditValue
  after: AuditValue
}

export interface AuditLog {
  id: string
  createdAt: string
  actor: { id: string; name: string; avatarUrl: string | null }
  action: AuditAction
  module: AuditModule
  record: { id: string; label: string } | null
  ip: string
  userAgent: string
  branchId: string | null
  changes: AuditChange[]
}
