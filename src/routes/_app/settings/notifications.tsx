import { createFileRoute } from '@tanstack/react-router'
import { NotificationPrefsPage } from '@/features/settings/components/notification-prefs-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/notifications')({
  beforeLoad: requirePermission('settings.view'),
  component: NotificationPrefsPage,
})
