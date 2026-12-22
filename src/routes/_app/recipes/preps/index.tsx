import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { PrepsPage } from '@/features/recipes/components/preps-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/recipes/preps/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('menu.view'),
  component: PrepsPage,
})
