import { createFileRoute } from '@tanstack/react-router'
import { EndOfDayPage } from '@/features/reports/components/end-of-day-page'
import { endOfDaySearchSchema } from '@/features/reports/schemas/report-search'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/reports/end-of-day')({
  validateSearch: (search: Record<string, unknown>) => endOfDaySearchSchema.parse(search),
  beforeLoad: requirePermission('reports.view'),
  component: EndOfDayPage,
})
