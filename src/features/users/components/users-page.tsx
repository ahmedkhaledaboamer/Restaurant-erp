import { getRouteApi } from '@tanstack/react-router'
import type { SortingState } from '@tanstack/react-table'
import { Power, PowerOff, Trash2, UserPlus, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import {
  DataTable,
  type FilterDef,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { ROLE_COLOR_CLASSES } from '@/features/roles/components/role-badge'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { useUserLookups } from '../api/use-user-lookups'
import { fetchAllUsers, useBulkUsers, useUsers } from '../api/use-users'
import type { BulkUserAction, User } from '../schemas/user.schema'
import { useUserActions } from './use-user-actions'
import { useUserColumns } from './use-user-columns'
import { UserFormDrawer } from './user-form-drawer'
import { UserQuickView } from './user-quick-view'
import { UsersRolesTabs } from './users-roles-tabs'

const routeApi = getRouteApi('/_app/users/')
const DEFAULT_SORT: SortingState = [{ id: 'name', desc: false }]

export function UsersPage() {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const can = usePermissions()
  const confirm = useConfirm()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const lookups = useUserLookups()
  const { actionsFor, dialogs, currentUserId } = useUserActions()
  const bulk = useBulkUsers()

  /* ─── Drawers: create (?new=1), quick view (?preview=id), edit (local) ─── */
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const previewId = typeof search.preview === 'string' ? search.preview : undefined

  const setParam = useCallback(
    (key: string, value: string | undefined) =>
      void navigate({
        search: (prev: TableSearch) => {
          const next = { ...prev }
          if (value === undefined) delete next[key]
          else next[key] = value
          return next
        },
        replace: true,
      }),
    [navigate],
  )

  const openCreate = useCallback(() => {
    setEditing(null)
    setFormOpen(true)
  }, [])
  const openEdit = useCallback((user: User) => {
    setEditing(user)
    setFormOpen(true)
  }, [])

  // Deep link from the command palette: /users?new=1
  useEffect(() => {
    if (search.new === '1') {
      if (can('users.create')) openCreate()
      setParam('new', undefined)
    }
  }, [search.new, can, openCreate, setParam])

  /* ─── Table state (URL) ─── */
  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'role',
        label: t('users.fields.role'),
        type: 'multiSelect',
        options: lookups.roles.map((r) => ({
          value: r.id,
          label: localized(r),
          dotClassName: ROLE_COLOR_CLASSES[r.color].dot,
        })),
      },
      {
        id: 'branch',
        label: t('users.fields.branch'),
        type: 'select',
        options: lookups.branches.map((b) => ({ value: b.id, label: localized(b) })),
      },
      {
        id: 'status',
        label: t('users.fields.status'),
        type: 'status',
        options: [
          { value: 'active', label: t('users.status.active'), dotClassName: 'bg-success' },
          {
            value: 'inactive',
            label: t('users.status.inactive'),
            dotClassName: 'bg-muted-foreground',
          },
        ],
      },
      { id: 'lastLogin', label: t('users.fields.lastLogin'), type: 'dateRange' },
    ],
    [t, lookups.roles, lookups.branches, localized],
  )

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
  const query = useUsers(toListQuery(state))

  const getActions = useCallback(
    (user: User) =>
      actionsFor(user, {
        onView: () => setParam('preview', user.id),
        onEdit: () => openEdit(user),
      }),
    [actionsFor, setParam, openEdit],
  )
  const getQuickViewActions = useCallback(
    (user: User) => actionsFor(user, { onDeleted: () => setParam('preview', undefined) }),
    [actionsFor, setParam],
  )
  const columns = useUserColumns({ lookups, currentUserId, getActions })

  const runBulk = async (action: BulkUserAction, rows: User[], clear: () => void) => {
    const ids = rows.map((r) => r.id).filter((id) => id !== currentUserId)
    if (ids.length === 0) return
    if (action !== 'activate') {
      const ok = await confirm({
        title: t(`users.confirm.bulk.${action}Title`, { count: ids.length }),
        description:
          ids.length < rows.length
            ? `${t(`users.confirm.bulk.${action}Description`)} ${t('users.confirm.bulk.selfSkipped')}`
            : t(`users.confirm.bulk.${action}Description`),
        confirmLabel: action === 'delete' ? t('common.delete') : t('users.actions.deactivate'),
        destructive: true,
      })
      if (!ok) return
    }
    bulk.mutate({ action, ids })
    clear()
  }

  const canBulkEdit = can('users.edit')
  const canBulkDelete = can('users.delete')

  return (
    <>
      <PageHeader
        title={t('nav.usersRoles')}
        description={t('users.description')}
        breadcrumbs={[{ label: t('nav.groups.administration') }, { label: t('users.title') }]}
        actions={
          <Can permission="users.create">
            <Button onClick={openCreate}>
              <UserPlus />
              {t('users.new')}
            </Button>
          </Can>
        }
      >
        <UsersRolesTabs active="users" />
      </PageHeader>

      <DataTable
        tableId="users"
        ariaLabel={t('users.title')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(u) => u.id}
        filters={filters}
        searchPlaceholder={t('users.searchPlaceholder')}
        onRowClick={(u) => setParam('preview', u.id)}
        enableSelection={canBulkEdit || canBulkDelete}
        defaultHiddenColumns={['createdAt']}
        renderBulkActions={(rows, clear) => (
          <>
            {canBulkEdit && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void runBulk('activate', rows, clear)}
                >
                  <Power />
                  {t('users.actions.activate')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void runBulk('deactivate', rows, clear)}
                >
                  <PowerOff />
                  {t('users.actions.deactivate')}
                </Button>
              </>
            )}
            {canBulkDelete && (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => void runBulk('delete', rows, clear)}
              >
                <Trash2 />
                {t('common.delete')}
              </Button>
            )}
          </>
        )}
        emptyState={{
          icon: Users,
          title: t('users.emptyTitle'),
          description: t('users.emptyDescription'),
          action: can('users.create') ? (
            <Button onClick={openCreate}>
              <UserPlus />
              {t('users.new')}
            </Button>
          ) : undefined,
        }}
        exportOptions={{ fileName: 'users', fetchAll: (s) => fetchAllUsers(toListQuery(s)) }}
      />

      <UserQuickView
        userId={previewId}
        lookups={lookups}
        onClose={() => setParam('preview', undefined)}
        onEdit={(user) => {
          setParam('preview', undefined)
          openEdit(user)
        }}
        getActions={getQuickViewActions}
      />
      <UserFormDrawer
        open={formOpen}
        onOpenChange={setFormOpen}
        user={editing}
        isSelf={editing?.id === currentUserId}
      />
      {dialogs}
    </>
  )
}
