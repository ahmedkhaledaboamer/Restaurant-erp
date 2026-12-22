import { createFileRoute } from '@tanstack/react-router'
import { ChannelsPage } from '@/features/settings/components/channels-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/channels')({
  beforeLoad: requirePermission('settings.view'),
  component: ChannelsPage,
})
