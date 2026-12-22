import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { ReturnsPage } from '@/features/purchasing/components/returns-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/purchasing/returns')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('purchasing.view'),
  component: ReturnsPage,
})
