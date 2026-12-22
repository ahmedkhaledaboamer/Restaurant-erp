import { createFileRoute } from '@tanstack/react-router'
import { SettingsLayout } from '@/features/settings/components/settings-layout'

/** Preferences are open to everyone; profile & branches are guarded per child route. */
export const Route = createFileRoute('/_app/settings')({
  component: SettingsLayout,
})
