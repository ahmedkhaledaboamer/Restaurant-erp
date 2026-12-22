import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { AuditLogPage } from '@/features/audit-log/components/audit-log-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/audit-log')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('audit.view'),
  component: AuditLogPage,
})
