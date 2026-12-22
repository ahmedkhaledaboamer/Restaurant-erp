import { createFileRoute } from '@tanstack/react-router'
import { FloorEditorPage } from '@/features/tables/components/floor-editor-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/tables/editor')({
  beforeLoad: requirePermission('tables.create'),
  component: FloorEditorPage,
})
