import { createFileRoute } from '@tanstack/react-router'
import { KitchenPrintersPage } from '@/features/settings/components/kitchen-printers-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/kitchen')({
  beforeLoad: requirePermission('settings.view'),
  component: KitchenPrintersPage,
})
