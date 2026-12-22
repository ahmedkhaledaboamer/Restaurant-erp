import type { ColumnDef } from '@tanstack/react-table'
import { Eye } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { RowActions } from '@/components/shared/data-table'
import { UserAvatar } from '@/components/shared/user-avatar'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { useLocale } from '@/hooks/use-locale'
import type { AuditLog } from '../schemas/audit.schema'
import { AuditActionBadge, AuditModuleLabel } from './audit-action-badge'

/** Columns shared by the Audit Log page and the user "Activity" tab. */
export function useAuditColumns({
  hideUser = false,
  onView,
}: {
  hideUser?: boolean
  onView: (entry: AuditLog) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data: branches } = useBranchOptions()

  return useMemo<ColumnDef<AuditLog>[]>(() => {
    const branchName = (id: string | null) => {
      if (!id) return ''
      const branch = branches?.find((b) => b.id === id)
      return branch ? locale.localized(branch) : id
    }

    const columns: ColumnDef<AuditLog>[] = [
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('audit.columns.dateTime'),
        meta: {
          label: t('audit.columns.dateTime'),
          filterId: 'date',
          exportValue: (l) => locale.dateTime(l.createdAt),
          headerClassName: 'min-w-36',
        },
        cell: ({ row }) => (
          <div className="leading-tight">
            <div className="num whitespace-nowrap font-medium">
              {locale.date(row.original.createdAt)}
            </div>
            <div className="num whitespace-nowrap text-xs text-muted-foreground">
              {locale.time(row.original.createdAt)}
            </div>
          </div>
        ),
      },
      {
        id: 'user',
        accessorFn: (l) => l.actor.name,
        header: t('audit.columns.user'),
        meta: {
          label: t('audit.columns.user'),
          filterId: 'user',
          exportValue: (l) => l.actor.name,
        },
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-2">
            <UserAvatar
              name={row.original.actor.name}
              src={row.original.actor.avatarUrl}
              size="xs"
            />
            <span className="truncate font-medium">{row.original.actor.name}</span>
          </div>
        ),
      },
      {
        id: 'action',
        accessorKey: 'action',
        header: t('audit.columns.action'),
        meta: {
          label: t('audit.columns.action'),
          filterId: 'action',
          exportValue: (l) => t(`audit.actions.${l.action}`),
        },
        cell: ({ row }) => <AuditActionBadge action={row.original.action} />,
      },
      {
        id: 'module',
        accessorKey: 'module',
        header: t('audit.columns.module'),
        meta: {
          label: t('audit.columns.module'),
          filterId: 'module',
          exportValue: (l) => t(`nav.${l.module}`),
        },
        cell: ({ row }) => <AuditModuleLabel module={row.original.module} />,
      },
      {
        id: 'record',
        accessorFn: (l) => l.record?.label ?? '',
        header: t('audit.columns.record'),
        meta: {
          label: t('audit.columns.record'),
          exportValue: (l) => (l.record ? `${l.record.label} (${l.record.id})` : ''),
          headerClassName: 'min-w-44',
        },
        cell: ({ row }) =>
          row.original.record ? (
            <div className="min-w-0 leading-tight">
              <div className="truncate font-medium">{row.original.record.label}</div>
              <div className="ltr-content truncate font-mono text-[11px] text-muted-foreground">
                {row.original.record.id}
              </div>
            </div>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: 'branch',
        accessorFn: (l) => branchName(l.branchId),
        enableSorting: false,
        header: t('audit.columns.branch'),
        meta: { label: t('audit.columns.branch'), exportValue: (l) => branchName(l.branchId) },
        cell: ({ getValue }) => (
          <span className="whitespace-nowrap">{String(getValue()) || '—'}</span>
        ),
      },
      {
        id: 'ip',
        accessorKey: 'ip',
        header: t('audit.columns.ip'),
        meta: { label: t('audit.columns.ip') },
        cell: ({ row }) => (
          <span className="ltr-content whitespace-nowrap font-mono text-xs text-muted-foreground">
            {row.original.ip}
          </span>
        ),
      },
      {
        id: 'actions',
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">{t('table.rowActions')}</span>,
        meta: { fixed: true, headerClassName: 'w-12', cellClassName: 'w-12' },
        cell: ({ row }) => (
          <RowActions
            actions={[
              { label: t('audit.viewDetails'), icon: Eye, onSelect: () => onView(row.original) },
            ]}
          />
        ),
      },
    ]
    return hideUser ? columns.filter((c) => c.id !== 'user') : columns
  }, [t, locale, branches, hideUser, onView])
}
