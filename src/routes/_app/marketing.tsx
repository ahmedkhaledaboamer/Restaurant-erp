import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { MarketingPage } from '@/features/marketing/components/marketing-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/marketing')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission(['customers.view', 'loyalty.view'], 'any'),
  component: MarketingPage,
})
