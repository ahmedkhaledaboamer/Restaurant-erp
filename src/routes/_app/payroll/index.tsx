import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { PayrollPage } from '@/features/payroll/components/payroll-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/payroll/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('payroll.view'),
  component: PayrollPage,
})
