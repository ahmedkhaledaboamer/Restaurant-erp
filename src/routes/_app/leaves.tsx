import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { LeavesPage } from '@/features/leaves/components/leaves-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/leaves')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission(['attendance.view', 'employees.view'], 'any'),
  component: LeavesPage,
})
