import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { WastePage } from '@/features/waste/components/waste-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/inventory/waste')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('inventory.view'),
  component: WastePage,
})
