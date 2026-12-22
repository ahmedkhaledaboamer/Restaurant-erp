import { createFileRoute } from '@tanstack/react-router'
import { ChartOfAccountsPage } from '@/features/accounting/components/chart-of-accounts-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/accounting/')({
  beforeLoad: requirePermission('accounting.view'),
  component: ChartOfAccountsPage,
})
