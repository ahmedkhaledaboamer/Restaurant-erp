import { z } from 'zod'
import { DASHBOARD_RANGES } from '@/features/dashboard/lib/dashboard'

export const REPORT_AREAS = [
  'sales',
  'menu',
  'kitchen',
  'inventory',
  'finance',
  'staff',
  'customers',
] as const
export type ReportArea = (typeof REPORT_AREAS)[number]

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

/** /reports — library search and area filter */
export const reportsLibrarySearchSchema = z.object({
  q: z.string().max(60).optional().catch(undefined),
  area: z
    .enum([...REPORT_AREAS, 'favourites'])
    .optional()
    .catch(undefined),
})

/** /reports/$reportId — the period lives in the URL so a report can be bookmarked and shared */
export const reportSearchSchema = z.object({
  range: z
    .enum([...DASHBOARD_RANGES, 'custom'])
    .optional()
    .catch(undefined),
  from: isoDay.optional().catch(undefined),
  to: isoDay.optional().catch(undefined),
})

/** /reports/end-of-day */
export const endOfDaySearchSchema = z.object({
  date: isoDay.optional().catch(undefined),
})
