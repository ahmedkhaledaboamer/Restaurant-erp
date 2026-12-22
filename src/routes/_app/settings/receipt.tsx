import { createFileRoute } from '@tanstack/react-router'
import { ReceiptDesignerPage } from '@/features/settings/components/receipt-designer-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/settings/receipt')({
  beforeLoad: requirePermission('settings.view'),
  component: ReceiptDesignerPage,
})
