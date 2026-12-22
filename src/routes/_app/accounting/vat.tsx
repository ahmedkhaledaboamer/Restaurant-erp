import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { VatPage } from '@/features/vat/components/vat-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/accounting/vat')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('accounting.view'),
  component: VatPage,
})
