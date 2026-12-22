import { createFileRoute } from '@tanstack/react-router'
import { HrSettingsPage } from '@/features/settings/components/people-settings-pages'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/hr')({
  beforeLoad: requirePermission('settings.view'),
  component: HrSettingsPage,
})
