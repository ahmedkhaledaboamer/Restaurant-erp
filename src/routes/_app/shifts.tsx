import { createFileRoute } from '@tanstack/react-router'
import { ShiftsPage } from '@/features/shifts/components/shifts-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/shifts')({
  beforeLoad: requirePermission('pos.pay'),
  component: ShiftsPage,
})
