import { createFileRoute } from '@tanstack/react-router'
import { OrderHistoryPage } from '@/features/customer-account/components/order-history-page'

export const Route = createFileRoute('/_shop/account/orders')({
  component: OrderHistoryPage,
})
