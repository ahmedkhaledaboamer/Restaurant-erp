import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { UsagePage } from '@/features/inventory/components/usage-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/inventory/usage')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('inventory.view'),
  component: UsagePage,
})
