import { createFileRoute } from '@tanstack/react-router'
import { WaiterPage } from '@/features/tables/components/waiter-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/waiter')({
  beforeLoad: requirePermission(['tables.view', 'pos.create']),
  staticData: { chrome: 'focus' },
  component: WaiterPage,
})
