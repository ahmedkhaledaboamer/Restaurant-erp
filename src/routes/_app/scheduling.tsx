import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { SchedulePage } from '@/features/scheduling/components/schedule-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/scheduling')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('attendance.view'),
  component: SchedulePage,
})
