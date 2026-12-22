import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { ExpensesPage } from '@/features/expenses/components/expenses-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/expenses')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('expenses.view'),
  component: ExpensesPage,
})
