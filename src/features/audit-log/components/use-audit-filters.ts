import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { FilterDef } from '@/components/shared/data-table'
import { useUsers } from '@/features/users/api/use-users'
import { usePermission } from '@/hooks/use-permission'
import { MODULES } from '@/lib/modules'
import { AUDIT_ACTIONS } from '../schemas/audit.schema'
import { AUDIT_ACTION_STYLE, moduleIcon } from './audit-action-badge'

const USER_OPTIONS_QUERY = { page: 1, pageSize: 500, sort: [{ id: 'name', desc: false }] }

/** Shared by the Audit Log page and the user Activity tab. */
export function useAuditFilters({ includeUser }: { includeUser: boolean }) {
  const { t } = useTranslation()
  const canViewUsers = usePermission('users.view')
  const users = useUsers(USER_OPTIONS_QUERY, { enabled: includeUser && canViewUsers })

  return useMemo<FilterDef[]>(() => {
    const defs: FilterDef[] = []
    if (includeUser && canViewUsers) {
      defs.push({
        id: 'user',
        label: t('audit.columns.user'),
        type: 'multiSelect',
        options: (users.data?.data ?? []).map((u) => ({ value: u.id, label: u.name })),
      })
    }
    defs.push(
      {
        id: 'action',
        label: t('audit.columns.action'),
        type: 'multiSelect',
        options: AUDIT_ACTIONS.map((a) => ({
          value: a,
          label: t(`audit.actions.${a}`),
          icon: AUDIT_ACTION_STYLE[a].icon,
        })),
      },
      {
        id: 'module',
        label: t('audit.columns.module'),
        type: 'multiSelect',
        options: [...MODULES.map((m) => m.key), 'auth' as const].map((key) => ({
          value: key,
          label: t(`nav.${key}`),
          icon: moduleIcon(key),
        })),
      },
      { id: 'date', label: t('audit.columns.dateTime'), type: 'dateRange' },
    )
    return defs
  }, [t, includeUser, canViewUsers, users.data])
}
