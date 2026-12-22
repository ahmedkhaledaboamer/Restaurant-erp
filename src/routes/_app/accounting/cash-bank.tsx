import { createFileRoute } from '@tanstack/react-router'
import { CashBankPage } from '@/features/accounting/components/cash-bank-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/accounting/cash-bank')({
  beforeLoad: requirePermission('accounting.view'),
  component: CashBankPage,
})
