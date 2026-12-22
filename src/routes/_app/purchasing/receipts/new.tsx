import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { GrnPage } from '@/features/purchasing/components/grn-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/purchasing/receipts/new')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission(['purchasing.edit', 'inventory.create'], 'any'),
  component: GrnPage,
})
