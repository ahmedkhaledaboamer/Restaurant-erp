import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { UsersPage } from '@/features/users/components/users-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/users/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('users.view'),
  component: UsersPage,
})
