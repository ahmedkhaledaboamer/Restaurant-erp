import { createFileRoute } from '@tanstack/react-router'
import { ReportPage } from '@/features/reports/components/report-page'
import { reportSearchSchema } from '@/features/reports/schemas/report-search'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/reports/$reportId')({
  validateSearch: (search: Record<string, unknown>) => reportSearchSchema.parse(search),
  beforeLoad: requirePermission('reports.view'),
  component: ReportPage,
})
