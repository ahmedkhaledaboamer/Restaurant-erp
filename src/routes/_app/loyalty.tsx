import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { LoyaltyPage } from '@/features/loyalty/components/loyalty-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/loyalty')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('loyalty.view'),
  component: LoyaltyPage,
})
