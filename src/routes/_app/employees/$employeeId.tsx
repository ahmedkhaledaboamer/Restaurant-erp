import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { EmployeeProfilePage } from '@/features/employees/components/employee-profile-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/employees/$employeeId')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('employees.view'),
  component: EmployeeProfilePage,
})
