import { createFileRoute } from '@tanstack/react-router'
import { CountSheetPage } from '@/features/stock-count/components/count-sheet-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/inventory/counts/$countId')({
  beforeLoad: requirePermission('inventory.view'),
  component: CountSheetPage,
})
