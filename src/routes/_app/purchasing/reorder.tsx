import { createFileRoute } from '@tanstack/react-router'
import { ReorderPage } from '@/features/purchasing/components/reorder-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/purchasing/reorder')({
  beforeLoad: requirePermission('purchasing.view'),
  component: ReorderPage,
})
