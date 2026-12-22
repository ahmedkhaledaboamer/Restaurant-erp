import { createFileRoute } from '@tanstack/react-router'
import { ModifierGroupsPage } from '@/features/menu-management/components/modifier-groups-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/menu-management/modifiers')({
  beforeLoad: requirePermission('menu.view'),
  component: ModifierGroupsPage,
})
