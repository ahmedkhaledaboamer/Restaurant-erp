import { createFileRoute } from '@tanstack/react-router'
import { LimitsPage } from '@/features/settings/components/limits-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/limits')({
  beforeLoad: requirePermission('settings.view'),
  component: LimitsPage,
})
