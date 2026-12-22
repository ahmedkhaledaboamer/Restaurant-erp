import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { PaymentsPage } from '@/features/purchasing/components/payments-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/purchasing/payments')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('purchasing.view'),
  component: PaymentsPage,
})
