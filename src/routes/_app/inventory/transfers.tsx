import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { TransfersPage } from '@/features/inventory/components/transfers-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/inventory/transfers')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('inventory.view'),
  component: TransfersPage,
})
