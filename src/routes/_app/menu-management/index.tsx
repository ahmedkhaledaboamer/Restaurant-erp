import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { ItemsPage } from '@/features/menu-management/components/items-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/menu-management/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('menu.view'),
  component: ItemsPage,
})
