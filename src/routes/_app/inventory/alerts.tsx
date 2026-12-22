import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { AlertsPage } from '@/features/inventory/components/alerts-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/inventory/alerts')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission(['inventory.view', 'purchasing.view'], 'any'),
  component: AlertsPage,
})
