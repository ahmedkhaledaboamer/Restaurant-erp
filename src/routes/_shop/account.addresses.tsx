import { createFileRoute } from '@tanstack/react-router'
import { AddressesPage } from '@/features/customer-account/components/addresses-page'

export const Route = createFileRoute('/_shop/account/addresses')({
  component: AddressesPage,
})
