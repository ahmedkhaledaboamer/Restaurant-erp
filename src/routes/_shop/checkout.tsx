import { createFileRoute } from '@tanstack/react-router'
import { menuQuery } from '@/features/customer-menu/api/use-menu'
import { CheckoutPage } from '@/features/checkout/components/checkout-page'

export const Route = createFileRoute('/_shop/checkout')({
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(menuQuery)
  },
  component: CheckoutPage,
})
