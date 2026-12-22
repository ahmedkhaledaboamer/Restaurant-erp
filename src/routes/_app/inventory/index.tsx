import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { StockPage } from '@/features/inventory/components/stock-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/inventory/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('inventory.view'),
  component: StockPage,
})
