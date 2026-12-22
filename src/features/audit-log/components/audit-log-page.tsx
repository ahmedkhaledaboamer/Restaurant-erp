import { getRouteApi } from '@tanstack/react-router'
import type { SortingState } from '@tanstack/react-table'
import { ScrollText } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DataTable,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { PageHeader } from '@/components/shared/page-header'
import { usePermission } from '@/hooks/use-permission'
import { fetchAllAuditLogs, useAuditLogs } from '../api/use-audit'
import type { AuditLog } from '../schemas/audit.schema'
import { AuditDetailDrawer } from './audit-detail-drawer'
import { useAuditColumns } from './use-audit-columns'
import { useAuditFilters } from './use-audit-filters'

const routeApi = getRouteApi('/_app/audit-log')
const DEFAULT_SORT: SortingState = [{ id: 'createdAt', desc: true }]

export function AuditLogPage() {
  const { t } = useTranslation()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const canExport = usePermission('audit.export')
  const [selected, setSelected] = useState<AuditLog | null>(null)

  const filters = useAuditFilters({ includeUser: true })
  const onSearchChange = useCallback(
    (next: TableSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  const [state, setState] = useTableUrlState({
    search,
    onSearchChange,
    filters,
    defaultSort: DEFAULT_SORT,
  })
  const query = useAuditLogs(toListQuery(state))
  const columns = useAuditColumns({ onView: setSelected })

  return (
    <>
      <PageHeader
        title={t('audit.title')}
        description={t('audit.description')}
        breadcrumbs={[{ label: t('nav.groups.administration') }, { label: t('audit.title') }]}
      />
      <DataTable
        tableId="audit-log"
        ariaLabel={t('audit.title')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(l) => l.id}
        filters={filters}
        searchPlaceholder={t('audit.searchPlaceholder')}
        onRowClick={setSelected}
        defaultHiddenColumns={['branch']}
        emptyState={{
          icon: ScrollText,
          title: t('audit.emptyTitle'),
          description: t('audit.emptyDescription'),
        }}
        exportOptions={
          canExport
            ? { fileName: 'audit-log', fetchAll: (s) => fetchAllAuditLogs(toListQuery(s)) }
            : undefined
        }
      />
      <AuditDetailDrawer entry={selected} onClose={() => setSelected(null)} />
    </>
  )
}
