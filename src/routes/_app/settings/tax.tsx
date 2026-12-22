import { createFileRoute } from '@tanstack/react-router'
import { TaxChargesPage } from '@/features/settings/components/tax-charges-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/tax')({
  beforeLoad: requirePermission('settings.view'),
  component: TaxChargesPage,
})
