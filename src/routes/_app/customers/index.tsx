import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { CustomersPage } from '@/features/customers/components/customers-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/customers/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('customers.view'),
  component: CustomersPage,
})
