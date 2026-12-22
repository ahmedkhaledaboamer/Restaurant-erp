import type { KdsStation, KdsView } from '@/features/kds/schemas/kds.schema'
import type { ListQuery } from '@/services/api'

/**
 * Query keys of every operations screen. Everything under `live` changes with the order-event
 * stream and is refreshed by `useOrderEvents`; `reports` only when money moves.
 */
export const opsKeys = {
  all: ['ops'] as const,
  menu: () => ['ops', 'menu'] as const,
  settings: () => ['ops', 'settings'] as const,
  live: () => ['ops', 'live'] as const,
  active: (branchId: string | null) => ['ops', 'live', 'active', branchId] as const,
  delivery: (branchId: string | null) => ['ops', 'live', 'delivery', branchId] as const,
  order: (orderId: string) => ['ops', 'live', 'order', orderId] as const,
  floor: (branchId: string | null) => ['ops', 'live', 'floor', branchId] as const,
  inbox: (branchId: string | null) => ['ops', 'live', 'inbox', branchId] as const,
  kds: (branchId: string | null, station: KdsStation, view: KdsView) =>
    ['ops', 'live', 'kds', branchId, station, view] as const,
  kdsAll: () => ['ops', 'live', 'kds'] as const,
  currentShift: () => ['ops', 'live', 'shift'] as const,
  drivers: (branchId: string | null) => ['ops', 'live', 'drivers', branchId] as const,
  reports: () => ['ops', 'reports'] as const,
  list: (query: ListQuery) => ['ops', 'reports', 'orders', query] as const,
  shifts: (branchId: string | null) => ['ops', 'reports', 'shifts', branchId] as const,
  report: (shiftId: string) => ['ops', 'reports', 'report', shiftId] as const,
  staff: () => ['ops', 'reports', 'staff'] as const,
  customer: (phone: string) => ['ops', 'customer', phone] as const,
}
