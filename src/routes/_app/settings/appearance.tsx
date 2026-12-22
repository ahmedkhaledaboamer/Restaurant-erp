import { createFileRoute } from '@tanstack/react-router'
import { AppearancePage } from '@/features/settings/components/appearance-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/appearance')({
  beforeLoad: requirePermission('settings.view'),
  component: AppearancePage,
})
