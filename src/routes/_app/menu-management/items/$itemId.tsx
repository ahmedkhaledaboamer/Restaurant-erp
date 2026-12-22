import { createFileRoute } from '@tanstack/react-router'
import { ItemEditorPage } from '@/features/menu-management/components/item-editor-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/menu-management/items/$itemId')({
  validateSearch: (raw: Record<string, unknown>): { tab?: string } =>
    typeof raw.tab === 'string' ? { tab: raw.tab } : {},
  beforeLoad: requirePermission('menu.view'),
  component: ItemEditorPage,
})
