import { createFileRoute } from '@tanstack/react-router'
import { StatementsPage } from '@/features/accounting/components/statements-page'
import { statementSearchSchema } from '@/features/accounting/schemas/accounting.schema'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/accounting/statements')({
  validateSearch: (search: Record<string, unknown>) => statementSearchSchema.parse(search),
  beforeLoad: requirePermission('accounting.view'),
  component: StatementsPage,
})
