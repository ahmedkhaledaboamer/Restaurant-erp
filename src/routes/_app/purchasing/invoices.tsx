import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { InvoicesPage } from '@/features/purchasing/components/invoices-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/purchasing/invoices')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('purchasing.view'),
  component: InvoicesPage,
})
