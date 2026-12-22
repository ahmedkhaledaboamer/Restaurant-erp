import { createFileRoute } from '@tanstack/react-router'
import { ShopLayout } from '@/components/storefront/shop-layout'

/** Public storefront (no sign-in, no admin chrome). Code-split away from the admin app. */
export const Route = createFileRoute('/_shop')({
  component: ShopLayout,
})
