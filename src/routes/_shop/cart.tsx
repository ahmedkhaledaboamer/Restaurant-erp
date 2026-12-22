import { createFileRoute } from '@tanstack/react-router'
import { menuQuery } from '@/features/customer-menu/api/use-menu'
import { CartPage } from '@/features/cart/components/cart-page'

export const Route = createFileRoute('/_shop/cart')({
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(menuQuery)
  },
  component: CartPage,
})
