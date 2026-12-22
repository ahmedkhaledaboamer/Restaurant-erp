import { z } from 'zod'
import { DASHBOARD_RANGES } from '../lib/dashboard'

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

/** Dashboard filters live in the URL so a view can be bookmarked and shared. */
export const dashboardSearchSchema = z.object({
  range: z
    .enum([...DASHBOARD_RANGES, 'custom'])
    .optional()
    .catch(undefined),
  from: isoDay.optional().catch(undefined),
  to: isoDay.optional().catch(undefined),
  /** Compare with the previous period of the same length (on unless turned off) */
  compare: z
    .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
    .optional()
    .catch(undefined),
})
export type DashboardSearch = z.infer<typeof dashboardSearchSchema>
