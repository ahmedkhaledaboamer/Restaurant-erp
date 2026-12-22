import { createFileRoute } from '@tanstack/react-router'
import { DeliveryZonesPage } from '@/features/settings/components/delivery-zones-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/delivery')({
  beforeLoad: requirePermission('settings.view'),
  component: DeliveryZonesPage,
})
