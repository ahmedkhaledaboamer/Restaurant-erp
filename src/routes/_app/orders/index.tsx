import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { OrdersPage } from '@/features/orders/components/orders-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/orders/')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('orders.view'),
  component: OrdersPage,
})
