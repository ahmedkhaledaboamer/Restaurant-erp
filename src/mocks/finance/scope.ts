/** Request helpers shared by the analytics and finance handlers. */
import type { CompareMode } from '@/features/dashboard/schemas/analytics.schema'
import { db, type UserRecord } from '../db'
import { fail } from '../utils'
import { addDays, dubaiDate } from './facts'

const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Branches a request covers: the `branchId` asked for (when the user may see it), otherwise
 * every branch of the user — `null` when that is all of them.
 */
export function branchScope(user: UserRecord, branchId: string | null): string[] | null {
  const allowed = db.branches.filter((b) => user.branchIds.includes(b.id)).map((b) => b.id)
  if (branchId && branchId !== 'all') {
    if (!allowed.includes(branchId)) throw fail(403, 'FORBIDDEN', 'You cannot see this branch.')
    return [branchId]
  }
  return db.branches.every((b) => allowed.includes(b.id)) ? null : allowed
}

/** `from` / `to` (yyyy-MM-dd, Dubai) with a default of the last `defaultDays` days. */
export function dateRange(url: URL, defaultDays = 30) {
  const today = dubaiDate(Date.now())
  const from = url.searchParams.get('from') || addDays(today, -(defaultDays - 1))
  const to = url.searchParams.get('to') || today
  if (!DATE.test(from) || !DATE.test(to) || from > to)
    throw fail(400, 'INVALID_RANGE', 'Choose a valid date range.')
  if (Date.parse(to) - Date.parse(from) > 800 * 86_400_000)
    throw fail(400, 'RANGE_TOO_LONG', 'Choose a range of two years or less.')
  return { from, to }
}

export function compareMode(url: URL): CompareMode {
  const v = url.searchParams.get('compare')
  return v === 'lastYear' || v === 'none' ? v : 'previous'
}

export function requireDate(value: unknown, field = 'date') {
  if (typeof value !== 'string' || !DATE.test(value))
    throw fail(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', {
      [field]: 'validation.required',
    })
  return value
}
