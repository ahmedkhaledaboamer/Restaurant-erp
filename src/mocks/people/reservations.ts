/** Reservation read models: timeline tables, free-table suggestions and the floor-plan link. */
import {
  ACTIVE_RESERVATION_STATUSES,
  type Reservation,
  type TableSuggestion,
  type TimelineTable,
} from '@/features/reservations/schemas/reservation.schema'
import { dayKey } from '@/features/scheduling/lib/dates'
import { db } from '../db'

const MIN = 60_000

export const OPEN_TIME = '11:00'
export const CLOSE_TIME = '24:00'

export const startMs = (r: Pick<Reservation, 'date' | 'time'>) =>
  Date.parse(`${r.date}T${r.time}:00+04:00`)
export const endMs = (r: Pick<Reservation, 'date' | 'time' | 'durationMinutes'>) =>
  startMs(r) + r.durationMinutes * MIN

export function branchTables(branchId: string): TimelineTable[] {
  const areas = new Map(db.ops.areas.map((a) => [a.id, a]))
  return db.shop.tables
    .filter((t) => t.branchId === branchId)
    .map((t) => {
      const area = areas.get(t.areaId)
      return {
        id: t.id,
        number: t.number,
        seats: t.seats,
        areaId: t.areaId,
        areaNameEn: area?.nameEn ?? '—',
        areaNameAr: area?.nameAr ?? '—',
      }
    })
    .sort((a, b) => a.areaId.localeCompare(b.areaId) || a.number - b.number)
}

/** Reservations that hold one of these tables during [from, to). */
export function conflicts(
  tableIds: string[],
  from: number,
  to: number,
  exceptId?: string,
): Reservation[] {
  return db.people.reservations.filter(
    (r) =>
      r.id !== exceptId &&
      ACTIVE_RESERVATION_STATUSES.includes(r.status) &&
      r.tableIds.some((id) => tableIds.includes(id)) &&
      startMs(r) < to &&
      endMs(r) > from,
  )
}

/** Free tables for a booking, best fit first (fewest empty seats). */
export function suggestTables(opts: {
  branchId: string
  date: string
  time: string
  durationMinutes: number
  partySize: number
  exceptId?: string
}): TableSuggestion[] {
  const from = startMs(opts)
  const to = from + opts.durationMinutes * MIN
  return branchTables(opts.branchId)
    .filter((t) => t.seats >= opts.partySize && !conflicts([t.id], from, to, opts.exceptId).length)
    .map((t) => ({ ...t, fit: t.seats - opts.partySize }))
    .sort((a, b) => a.fit - b.fit || a.number - b.number)
}

/**
 * The upcoming booking shown on the POS floor plan: today, pending/confirmed, starting within
 * two hours (or up to 30 minutes late).
 */
export function floorReservation(tableId: string, now = Date.now()) {
  const today = dayKey(now)
  const next = db.people?.reservations
    .filter(
      (r) =>
        r.date === today &&
        (r.status === 'pending' || r.status === 'confirmed') &&
        r.tableIds.includes(tableId) &&
        startMs(r) > now - 30 * MIN &&
        startMs(r) < now + 120 * MIN,
    )
    .sort((a, b) => startMs(a) - startMs(b))[0]
  return next
    ? { name: next.name, at: new Date(startMs(next)).toISOString(), guests: next.partySize }
    : null
}
