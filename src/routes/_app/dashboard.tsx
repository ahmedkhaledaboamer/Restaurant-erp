import { createFileRoute } from '@tanstack/react-router'
import { DashboardPage } from '@/features/dashboard/components/dashboard-page'
import { dashboardSearchSchema } from '@/features/dashboard/schemas/dashboard-search'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/dashboard')({
  validateSearch: (search: Record<string, unknown>) => dashboardSearchSchema.parse(search),
  beforeLoad: requirePermission('dashboard.view'),
  component: DashboardPage,
})
