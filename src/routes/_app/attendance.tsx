import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { AttendancePage } from '@/features/attendance/components/attendance-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/attendance')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('attendance.view'),
  component: AttendancePage,
})
