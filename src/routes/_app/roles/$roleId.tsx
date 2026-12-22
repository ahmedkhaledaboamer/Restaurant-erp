import { createFileRoute } from '@tanstack/react-router'
import { RoleDetailsPage } from '@/features/roles/components/role-details-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/roles/$roleId')({
  beforeLoad: requirePermission('roles.view'),
  component: RoleDetailsPage,
})
