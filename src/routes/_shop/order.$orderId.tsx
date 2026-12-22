import { createFileRoute } from '@tanstack/react-router'
import { OrderTrackingPage } from '@/features/order-tracking/components/order-tracking-page'

interface OrderSearch {
  /** Set right after checkout: shows the success animation once */
  placed?: boolean
}

export const Route = createFileRoute('/_shop/order/$orderId')({
  validateSearch: (search: Record<string, unknown>): OrderSearch => ({
    placed: search.placed === true || search.placed === 'true' || search.placed === 1 || undefined,
  }),
  component: OrderRoute,
})

function OrderRoute() {
  const { orderId } = Route.useParams()
  const { placed } = Route.useSearch()
  return <OrderTrackingPage orderId={orderId} justPlaced={Boolean(placed)} />
}
