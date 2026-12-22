import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { PayrollRunPage } from '@/features/payroll/components/payroll-run-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/payroll/runs/$runId')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('payroll.view'),
  component: PayrollRunPage,
})
