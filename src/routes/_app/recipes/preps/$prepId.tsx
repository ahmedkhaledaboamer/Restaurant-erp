import { createFileRoute } from '@tanstack/react-router'
import { PrepEditorPage } from '@/features/recipes/components/prep-editor-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/recipes/preps/$prepId')({
  beforeLoad: requirePermission('menu.view'),
  component: PrepEditorPage,
})
