import { createFileRoute } from '@tanstack/react-router'
import { PreferencesPage } from '@/features/settings/components/preferences-page'

export const Route = createFileRoute('/_app/settings/preferences')({
  component: PreferencesPage,
})
