import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  History,
  KeyRound,
  LayoutGrid,
  Pencil,
  Power,
  PowerOff,
  ShieldCheck,
  UserX,
} from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { RowActions, type TableSearch } from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RoleBadge } from '@/features/roles/components/role-badge'
import { useRoleDescription } from '@/features/roles/components/use-role-description'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { isApiError } from '@/services/api'
import { useUserLookups } from '../api/use-user-lookups'
import { useUser } from '../api/use-users'
import { UserActivityTable } from './user-activity-table'
import { UserFormDrawer } from './user-form-drawer'
import { UserInfoList } from './user-info-list'
import { UserStatusBadge } from './user-status-badge'
import { useUserActions } from './use-user-actions'

const routeApi = getRouteApi('/_app/users/$userId')

function DetailsSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-40" />
        </div>
      </div>
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-3">
        <Skeleton className="h-80 lg:col-span-2" />
        <Skeleton className="h-80" />
      </div>
    </div>
  )
}

export function UserDetailsPage() {
  const { t } = useTranslation()
  const describe = useRoleDescription()
  const locale = useLocale()
  const can = usePermissions()
  const { userId } = routeApi.useParams()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const goTo = useNavigate()
  const lookups = useUserLookups()
  const query = useUser(userId)
  const { actionsFor, toggleStatus, resetPin, dialogs, currentUserId } = useUserActions()
  const [editOpen, setEditOpen] = useState(false)

  const tab = search.tab === 'activity' ? 'activity' : 'overview'
  const onActivitySearchChange = useCallback(
    (next: TableSearch) => void navigate({ search: { ...next, tab: 'activity' }, replace: true }),
    [navigate],
  )

  const back = (
    <Button variant="outline" asChild>
      <Link to="/users">
        <ArrowLeft className="rtl:-scale-x-100" />
        {t('users.backToUsers')}
      </Link>
    </Button>
  )

  if (query.isPending) return <DetailsSkeleton />
  if (query.isError) {
    const notFound = isApiError(query.error) && query.error.status === 404
    return notFound ? (
      <EmptyState
        icon={UserX}
        title={t('users.notFoundTitle')}
        description={t('users.notFoundDescription')}
        action={back}
      />
    ) : (
      <ErrorState
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    )
  }

  const user = query.data
  const role = lookups.roleById.get(user.roleId)
  const isSelf = user.id === currentUserId
  const permissionCount = role?.permissions.length ?? 0

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: t('nav.groups.administration') },
          { label: t('users.title'), to: '/users' },
          { label: user.name },
        ]}
        leading={
          <UserAvatar
            name={user.name}
            src={user.avatarUrl}
            size="xl"
            status={user.status}
            className="size-16 text-lg"
          />
        }
        title={
          <span className="flex items-center gap-3">
            <span className="truncate">{user.name}</span>
            <UserStatusBadge status={user.status} />
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {role && <RoleBadge color={role.color} name={locale.localized(role)} />}
            <span className="ltr-content">{user.email}</span>
          </span>
        }
        actions={
          <>
            <RowActions
              label={t('users.moreActions')}
              actions={actionsFor(user, { onDeleted: () => void goTo({ to: '/users' }) })}
            />
            <Can permission="users.edit">
              <Button onClick={() => setEditOpen(true)}>
                <Pencil />
                {t('common.edit')}
              </Button>
            </Can>
          </>
        }
      />

      <Tabs
        value={tab}
        onValueChange={(v) =>
          void navigate({ search: v === 'activity' ? { tab: v } : {}, replace: true })
        }
      >
        <TabsList variant="underline">
          <TabsTrigger value="overview">
            <LayoutGrid />
            {t('users.tabs.overview')}
          </TabsTrigger>
          <TabsTrigger value="activity">
            <History />
            {t('users.tabs.activity')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>{t('users.sections.details')}</CardTitle>
                <CardDescription>{t('users.sections.detailsDescription')}</CardDescription>
              </CardHeader>
              <CardContent>
                <UserInfoList user={user} lookups={lookups} />
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>{t('users.sections.access')}</CardTitle>
                  <CardDescription>{t('users.sections.accessDescription')}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {role ? (
                    <div className="rounded-lg border bg-muted/30 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <RoleBadge color={role.color} name={locale.localized(role)} />
                        <span className="text-xs text-muted-foreground">
                          {t('roles.permissionCount', { count: permissionCount })}
                        </span>
                      </div>
                      {role.description && (
                        <p className="mt-2 text-sm text-muted-foreground [unicode-bidi:plaintext]">
                          {describe(role)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <Skeleton className="h-16 w-full" />
                  )}
                  {role && can('roles.view') && (
                    <Button variant="outline" className="w-full" asChild>
                      <Link to="/roles/$roleId" params={{ roleId: role.id }}>
                        <ShieldCheck />
                        {t('users.viewPermissions')}
                      </Link>
                    </Button>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>{t('users.sections.security')}</CardTitle>
                  <CardDescription>{t('users.sections.securityDescription')}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Can permission="users.resetPin">
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => void resetPin(user)}
                    >
                      <KeyRound />
                      {t('users.actions.resetPin')}
                    </Button>
                  </Can>
                  <Can permission="users.edit">
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      disabled={isSelf}
                      onClick={() => void toggleStatus(user)}
                    >
                      {user.status === 'active' ? <PowerOff /> : <Power />}
                      {user.status === 'active'
                        ? t('users.actions.deactivate')
                        : t('users.actions.activate')}
                    </Button>
                  </Can>
                  {isSelf && (
                    <p className="text-xs text-muted-foreground">{t('users.form.activeSelf')}</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="activity" className="mt-6">
          {tab === 'activity' && (
            <UserActivityTable
              userId={user.id}
              search={search}
              onSearchChange={onActivitySearchChange}
            />
          )}
        </TabsContent>
      </Tabs>

      <UserFormDrawer open={editOpen} onOpenChange={setEditOpen} user={user} isSelf={isSelf} />
      {dialogs}
    </>
  )
}
