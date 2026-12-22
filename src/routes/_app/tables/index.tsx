import { createFileRoute } from '@tanstack/react-router'
import { FloorPage } from '@/features/tables/components/floor-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/tables/')({
  beforeLoad: requirePermission('tables.view'),
  component: FloorPage,
})
