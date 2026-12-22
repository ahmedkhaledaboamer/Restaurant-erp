import { createFileRoute } from '@tanstack/react-router'
import { LoyaltyPage } from '@/features/customer-account/components/loyalty-page'

export const Route = createFileRoute('/_shop/account/loyalty')({
  component: LoyaltyPage,
})
