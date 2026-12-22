import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { CountsPage } from '@/features/stock-count/components/counts-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/inventory/counts/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('inventory.view'),
  component: CountsPage,
})
