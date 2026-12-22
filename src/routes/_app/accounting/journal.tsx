import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { JournalPage } from '@/features/accounting/components/journal-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/accounting/journal')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('accounting.view'),
  component: JournalPage,
})
