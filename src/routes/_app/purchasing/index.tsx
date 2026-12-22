import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { OrdersPage } from '@/features/purchasing/components/orders-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/purchasing/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('purchasing.view'),
  component: OrdersPage,
})
