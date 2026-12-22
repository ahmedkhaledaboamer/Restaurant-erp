import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { UserDetailsPage } from '@/features/users/components/user-details-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/users/$userId')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('users.view'),
  component: UserDetailsPage,
})
