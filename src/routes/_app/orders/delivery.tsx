import { createFileRoute } from '@tanstack/react-router'
import { DeliveryBoardPage } from '@/features/orders/components/delivery-board-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/orders/delivery')({
  beforeLoad: requirePermission('orders.view'),
  component: DeliveryBoardPage,
})
