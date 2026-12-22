import { createFileRoute } from '@tanstack/react-router'
import { RolesPage } from '@/features/roles/components/roles-page'
import { requirePermission } from '@/lib/route-guards'

interface RolesSearch {
  /** `?new=1` opens the create-role dialog (command palette shortcut) */
  new?: '1'
}

export const Route = createFileRoute('/_app/roles/')({
  validateSearch: (raw: Record<string, unknown>): RolesSearch =>
    String(raw.new) === '1' ? { new: '1' } : {},
  beforeLoad: requirePermission('roles.view'),
  component: RolesPage,
})
