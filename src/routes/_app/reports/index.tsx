import { createFileRoute } from '@tanstack/react-router'
import { ReportsLibraryPage } from '@/features/reports/components/reports-library'
import { reportsLibrarySearchSchema } from '@/features/reports/schemas/report-search'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/reports/')({
  validateSearch: (search: Record<string, unknown>) => reportsLibrarySearchSchema.parse(search),
  beforeLoad: requirePermission('reports.view'),
  component: ReportsLibraryPage,
})
