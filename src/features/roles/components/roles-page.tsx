import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Lock, Plus, Search, SearchX, ShieldCheck, Users, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { RowActions } from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { UsersRolesTabs } from '@/features/users/components/users-roles-tabs'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { ALL_PERMISSIONS } from '@/lib/modules'
import { cn } from '@/lib/utils'
import { useRoles } from '../api/use-roles'
import type { Role } from '../schemas/role.schema'
import { ROLE_COLOR_CLASSES } from './role-badge'
import { useRoleActions } from './use-role-actions'
import { useRoleDescription } from './use-role-description'

const routeApi = getRouteApi('/_app/roles/')

function RoleCard({
  role,
  actions,
}: {
  role: Role
  actions: ReturnType<typeof useRoleActions>['actionsFor']
}) {
  const { t } = useTranslation()
  const describe = useRoleDescription()
  const { localized, number } = useLocale()
  const total = ALL_PERMISSIONS.length
  const granted = role.permissions.length
  const pct = Math.round((granted / total) * 100)
  const colors = ROLE_COLOR_CLASSES[role.color]

  return (
    <Card className="group relative flex flex-col transition-shadow focus-within:ring-2 focus-within:ring-ring/30 hover:shadow-elevated">
      <div className="flex items-start gap-3 p-5 pb-4">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', colors.soft)}>
          <ShieldCheck className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-semibold">
              {/* Stretched link: the whole card opens the permission matrix */}
              <Link
                to="/roles/$roleId"
                params={{ roleId: role.id }}
                className="outline-none after:absolute after:inset-0 after:rounded-xl"
              >
                {localized(role)}
              </Link>
            </h3>
            {role.isSystem ? (
              <Badge variant="muted" className="gap-1">
                <Lock aria-hidden />
                {t('roles.system')}
              </Badge>
            ) : (
              <Badge variant="brand">{t('roles.custom')}</Badge>
            )}
          </div>
          <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted-foreground [unicode-bidi:plaintext]">
            {describe(role) || t('roles.noDescription')}
          </p>
        </div>
        <div className="relative z-10 -me-2 -mt-1">
          <RowActions
            actions={actions(role)}
            label={t('roles.actionsFor', { name: localized(role) })}
          />
        </div>
      </div>

      <div className="mt-auto space-y-2 px-5 pb-4">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">{t('roles.permissions')}</span>
          <span className="num font-medium">
            {number(granted)} / {number(total)}
          </span>
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={granted}
          aria-label={t('roles.permissions')}
        >
          <div
            className={cn('h-full rounded-full', colors.dot)}
            style={{ width: `${Math.max(pct, 2)}%` }}
          />
        </div>
      </div>

      <div className="flex items-center justify-between border-t px-5 py-3 text-sm">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Users className="size-4" aria-hidden />
          {t('roles.usersCount', { count: role.usersCount })}
        </span>
        <span className="flex items-center gap-1 font-medium text-primary">
          {t('roles.managePermissions')}
          <ArrowRight
            className="size-3.5 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
            aria-hidden
          />
        </span>
      </div>
    </Card>
  )
}

export function RolesPage() {
  const { t } = useTranslation()
  const describe = useRoleDescription()
  const { localized } = useLocale()
  const can = usePermissions()
  const search = routeApi.useSearch()
  const navigate = useNavigate()
  const roles = useRoles()
  const [q, setQ] = useState('')
  const { actionsFor, openCreate, dialogs } = useRoleActions({
    onCreated: (role) => void navigate({ to: '/roles/$roleId', params: { roleId: role.id } }),
  })

  // Deep link from the command palette: /roles?new=1
  useEffect(() => {
    if (search.new === '1') {
      if (can('roles.create')) openCreate()
      void navigate({ to: '/roles', search: {}, replace: true })
    }
  }, [search.new, can, openCreate, navigate])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = roles.data ?? []
    if (!term) return list
    return list.filter((r) =>
      [r.nameEn, r.nameAr, r.description, describe(r)].some((v) => v.toLowerCase().includes(term)),
    )
  }, [roles.data, q, describe])

  const system = filtered.filter((r) => r.isSystem)
  const custom = filtered.filter((r) => !r.isSystem)

  let content
  if (roles.isPending) {
    content = (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton
            key={i}
            className="h-[214px] rounded-xl"
            style={{ animationDelay: `${i * 60}ms` }}
          />
        ))}
      </div>
    )
  } else if (roles.isError) {
    content = (
      <ErrorState
        error={roles.error}
        onRetry={() => void roles.refetch()}
        retrying={roles.isRefetching}
      />
    )
  } else if (filtered.length === 0) {
    content = (
      <EmptyState
        icon={SearchX}
        title={t('table.noResultsTitle')}
        description={t('roles.noResults', { q })}
        action={
          <Button variant="outline" onClick={() => setQ('')}>
            <X />
            {t('table.clearFilters')}
          </Button>
        }
      />
    )
  } else {
    content = (
      <div className="space-y-8">
        {[
          { key: 'custom', title: t('roles.customRoles'), list: custom },
          { key: 'system', title: t('roles.systemRoles'), list: system },
        ]
          .filter((g) => g.list.length > 0)
          .map((group) => (
            <section key={group.key} aria-labelledby={`roles-${group.key}`} className="space-y-3">
              <h2
                id={`roles-${group.key}`}
                className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"
              >
                {group.title}
                <span className="rounded-md bg-muted px-1.5 text-xs">{group.list.length}</span>
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {group.list
                  .slice()
                  .sort((a, b) => localized(a).localeCompare(localized(b)))
                  .map((role) => (
                    <RoleCard key={role.id} role={role} actions={actionsFor} />
                  ))}
              </div>
            </section>
          ))}
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title={t('nav.usersRoles')}
        description={t('roles.description')}
        breadcrumbs={[{ label: t('nav.groups.administration') }, { label: t('roles.title') }]}
        actions={
          <Can permission="roles.create">
            <Button onClick={() => openCreate()}>
              <Plus />
              {t('roles.new')}
            </Button>
          </Can>
        }
      >
        <UsersRolesTabs active="roles" />
      </PageHeader>

      <div className="mb-5">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setQ('')}
          placeholder={t('roles.searchPlaceholder')}
          aria-label={t('roles.searchPlaceholder')}
          leading={<Search />}
          containerClassName="w-full sm:w-72"
        />
      </div>
      {content}
      {dialogs}
    </>
  )
}
