/** Records only the mock server sees, for operations (POS, floor, KDS, shifts). */
import type { KdsStation } from '@/features/kds/schemas/kds.schema'
import type { Actor, KitchenStatus, OrderEvent } from '@/features/orders/schemas/order.schema'
import type { ApprovalAction, OpsSettings } from '@/features/orders/schemas/ops.schema'
import type { Shift } from '@/features/shifts/schemas/shift.schema'

export interface AreaRecord {
  id: string
  branchId: string
  nameEn: string
  nameAr: string
}

export interface DriverRecord {
  id: string
  branchId: string
  name: string
  phone: string
  vehicle: string
  offline: boolean
}

export interface BumpRecord {
  id: string
  ticketId: string
  orderId: string
  round: number
  station: KdsStation
  at: string
  by: Actor | null
  previous: { itemId: string; status: KitchenStatus; readyAt: string | null }[]
}

export interface CallRecord {
  id: string
  tableId: string
  branchId: string
  type: 'waiter' | 'bill'
  at: string
  doneAt: string | null
  doneBy: Actor | null
}

export interface ApprovalRecord {
  id: string
  action: ApprovalAction
  approver: Actor
  expiresAt: string
  used: boolean
}

export interface OpsDb {
  areas: AreaRecord[]
  drivers: DriverRecord[]
  shifts: Shift[]
  events: OrderEvent[]
  eventSeq: number
  bumps: BumpRecord[]
  calls: CallRecord[]
  approvals: ApprovalRecord[]
  settings: OpsSettings
  nextShiftNumber: number
}
