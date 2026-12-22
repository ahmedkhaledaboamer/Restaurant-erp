import type { SortingState } from '@tanstack/react-table'
import { History } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DataTable,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { fetchAllAuditLogs, useAuditLogs } from '@/features/audit-log/api/use-audit'
import { AuditDetailDrawer } from '@/features/audit-log/components/audit-detail-drawer'
import { useAuditFilters } from '@/features/audit-log/components/use-audit-filters'
import { useAuditColumns } from '@/features/audit-log/components/use-audit-columns'
import type { AuditLog } from '@/features/audit-log/schemas/audit.schema'

const DEFAULT_SORT: SortingState = [{ id: 'createdAt', desc: true }]

/** Everything one user did — an audit log scoped by `user`. Table state lives in the URL. */
export function UserActivityTable({
  userId,
  search,
  onSearchChange,
}: {
  userId: string
  search: TableSearch
  onSearchChange: (next: TableSearch) => void
}) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<AuditLog | null>(null)
  const filters = useAuditFilters({ includeUser: false })
  const [state, setState] = useTableUrlState({
    search,
    onSearchChange,
    filters,
    defaultSort: DEFAULT_SORT,
  })
  const scoped = useCallback(
    (s: typeof state) => {
      const query = toListQuery(s)
      return { ...query, filters: { ...query.filters, user: [userId] } }
    },
    [userId],
  )
  const query = useAuditLogs(scoped(state))
  const columns = useAuditColumns({ hideUser: true, onView: setSelected })

  return (
    <>
      <DataTable
        tableId="user-activity"
        ariaLabel={t('users.tabs.activity')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(l) => l.id}
        filters={filters}
        searchPlaceholder={t('audit.searchPlaceholder')}
        onRowClick={setSelected}
        defaultHiddenColumns={['branch', 'ip']}
        emptyState={{
          icon: History,
          title: t('users.noActivity'),
          description: t('users.noActivityDescription'),
        }}
        exportOptions={{
          fileName: `activity-${userId}`,
          fetchAll: (s) => fetchAllAuditLogs(scoped(s)),
        }}
      />
      <AuditDetailDrawer entry={selected} onClose={() => setSelected(null)} />
    </>
  )
}
