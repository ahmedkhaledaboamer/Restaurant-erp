import type { ColumnDef } from '@tanstack/react-table'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { type RowAction, RowActions } from '@/components/shared/data-table'
import { UserAvatar } from '@/components/shared/user-avatar'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { RoleBadge } from '@/features/roles/components/role-badge'
import { useLocale } from '@/hooks/use-locale'
import type { UserLookups } from '../api/use-user-lookups'
import type { User } from '../schemas/user.schema'
import { UserBranches } from './user-branches'
import { UserStatusBadge } from './user-status-badge'

export function useUserColumns({
  lookups,
  currentUserId,
  getActions,
}: {
  lookups: UserLookups
  currentUserId: string | undefined
  getActions: (user: User) => RowAction[]
}) {
  const { t } = useTranslation()
  const locale = useLocale()

  return useMemo<ColumnDef<User>[]>(() => {
    const { roleById, branchById, branches } = lookups
    const roleName = (id: string) => (roleById.has(id) ? locale.localized(roleById.get(id)) : '')
    const branchNames = (ids: string[]) =>
      ids.map((id) => (branchById.has(id) ? locale.localized(branchById.get(id)) : id)).join(', ')

    return [
      {
        id: 'name',
        accessorKey: 'name',
        header: t('users.fields.name'),
        enableHiding: false,
        meta: { label: t('users.fields.name'), headerClassName: 'min-w-52' },
        cell: ({ row }) => {
          const u = row.original
          return (
            <div className="flex min-w-0 items-center gap-3">
              <UserAvatar name={u.name} src={u.avatarUrl} size="sm" status={u.status} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 truncate font-medium">
                  {u.name}
                  {u.id === currentUserId && (
                    <span className="rounded bg-primary/10 px-1 text-[10px] font-semibold uppercase text-primary">
                      {t('users.you')}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )
        },
      },
      {
        id: 'email',
        accessorKey: 'email',
        header: t('users.fields.email'),
        meta: { label: t('users.fields.email') },
        cell: ({ row }) => (
          <span className="ltr-content text-muted-foreground">{row.original.email}</span>
        ),
      },
      {
        id: 'phone',
        accessorKey: 'phone',
        header: t('users.fields.phone'),
        meta: { label: t('users.fields.phone'), exportValue: (u) => u.phone },
        cell: ({ row }) => (
          <span className="ltr-content num whitespace-nowrap text-muted-foreground">
            {locale.phone(row.original.phone)}
          </span>
        ),
      },
      {
        id: 'role',
        accessorFn: (u) => roleName(u.roleId),
        header: t('users.fields.role'),
        meta: { label: t('users.fields.role'), filterId: 'role' },
        cell: ({ row }) => {
          const role = roleById.get(row.original.roleId)
          return role ? (
            <RoleBadge color={role.color} name={locale.localized(role)} />
          ) : (
            <span className="text-muted-foreground">—</span>
          )
        },
      },
      {
        id: 'branch',
        accessorFn: (u) => branchNames(u.branchIds),
        enableSorting: false,
        header: t('users.fields.branches'),
        meta: { label: t('users.fields.branches'), filterId: 'branch' },
        cell: ({ row }) => (
          <UserBranches
            branchIds={row.original.branchIds}
            branchById={branchById}
            totalBranches={branches.length}
          />
        ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('users.fields.status'),
        meta: {
          label: t('users.fields.status'),
          filterId: 'status',
          exportValue: (u) => t(`users.status.${u.status}`),
        },
        cell: ({ row }) => <UserStatusBadge status={row.original.status} />,
      },
      {
        id: 'lastLoginAt',
        accessorKey: 'lastLoginAt',
        header: t('users.fields.lastLogin'),
        meta: {
          label: t('users.fields.lastLogin'),
          filterId: 'lastLogin',
          exportValue: (u) => (u.lastLoginAt ? locale.dateTime(u.lastLoginAt) : ''),
        },
        cell: ({ row }) => {
          const at = row.original.lastLoginAt
          if (!at) return <span className="text-muted-foreground">{t('users.neverLoggedIn')}</span>
          return (
            <SimpleTooltip label={locale.dateTime(at)}>
              <span className="whitespace-nowrap text-muted-foreground" tabIndex={-1}>
                {locale.relative(at)}
              </span>
            </SimpleTooltip>
          )
        },
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('users.fields.createdAt'),
        meta: { label: t('users.fields.createdAt'), exportValue: (u) => locale.date(u.createdAt) },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap text-muted-foreground">
            {locale.date(row.original.createdAt)}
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
            actions={getActions(row.original)}
            label={t('users.actionsFor', { name: row.original.name })}
          />
        ),
      },
    ]
  }, [t, locale, lookups, currentUserId, getActions])
}
