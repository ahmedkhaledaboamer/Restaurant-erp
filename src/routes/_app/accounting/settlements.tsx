import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { SettlementsPage } from '@/features/accounting/components/settlements-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/accounting/settlements')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('accounting.view'),
  component: SettlementsPage,
})
