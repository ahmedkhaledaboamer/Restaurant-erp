import { createFileRoute } from '@tanstack/react-router'
import { DealsPage } from '@/features/menu-management/components/deals-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/menu-management/deals')({
  beforeLoad: requirePermission('menu.view'),
  component: DealsPage,
})
