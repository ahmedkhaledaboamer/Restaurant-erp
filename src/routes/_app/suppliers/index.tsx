import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { SuppliersPage } from '@/features/suppliers/components/suppliers-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/suppliers/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('suppliers.view'),
  component: SuppliersPage,
})
