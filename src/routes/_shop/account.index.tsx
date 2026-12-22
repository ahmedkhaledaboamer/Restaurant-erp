import { createFileRoute } from '@tanstack/react-router'
import { AccountHomePage } from '@/features/customer-account/components/account-home-page'

export const Route = createFileRoute('/_shop/account/')({
  component: AccountHomePage,
})
