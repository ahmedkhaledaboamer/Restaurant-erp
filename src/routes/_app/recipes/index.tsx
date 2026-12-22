import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { CostingPage } from '@/features/recipes/components/costing-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/recipes/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('menu.view'),
  component: CostingPage,
})
