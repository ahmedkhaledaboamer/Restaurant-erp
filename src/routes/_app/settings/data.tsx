import { createFileRoute } from '@tanstack/react-router'
import { DataToolsPage } from '@/features/settings/components/data-tools-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/data')({
  beforeLoad: requirePermission('settings.view'),
  component: DataToolsPage,
})
