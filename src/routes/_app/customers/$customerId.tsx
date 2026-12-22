import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { CustomerProfilePage } from '@/features/customers/components/customer-profile-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/customers/$customerId')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('customers.view'),
  component: CustomerProfilePage,
})
