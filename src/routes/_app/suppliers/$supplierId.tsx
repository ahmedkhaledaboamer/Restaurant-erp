import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { SupplierProfilePage } from '@/features/suppliers/components/supplier-profile-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/suppliers/$supplierId')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('suppliers.view'),
  component: SupplierProfilePage,
})
