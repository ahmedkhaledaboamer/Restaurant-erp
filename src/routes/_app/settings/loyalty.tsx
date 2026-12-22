import { createFileRoute } from '@tanstack/react-router'
import { LoyaltySettingsPage } from '@/features/settings/components/people-settings-pages'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/loyalty')({
  beforeLoad: requirePermission('settings.view'),
  component: LoyaltySettingsPage,
})
