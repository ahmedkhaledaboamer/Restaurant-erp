import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { ReceiptsPage } from '@/features/purchasing/components/receipts-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/purchasing/receipts/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('purchasing.view'),
  component: ReceiptsPage,
})
