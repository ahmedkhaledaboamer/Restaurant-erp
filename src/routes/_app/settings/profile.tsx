import { createFileRoute } from '@tanstack/react-router'
import { RestaurantProfilePage } from '@/features/settings/components/restaurant-profile-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/profile')({
  beforeLoad: requirePermission('settings.view'),
  component: RestaurantProfilePage,
})
