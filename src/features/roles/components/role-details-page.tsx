import { getRouteApi, Link, useBlocker, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  Info,
  Lock,
  Pencil,
  RotateCcw,
  Save,
  ShieldCheck,
  ShieldX,
  Users,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { RowActions } from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { ALL_PERMISSIONS, type Permission } from '@/lib/modules'
import { cn } from '@/lib/utils'
import { isApiError } from '@/services/api'
import { useRole, useUpdateRolePermissions } from '../api/use-roles'
import { ROLE_COLOR_CLASSES } from './role-badge'
import { PermissionMatrix } from './permission-matrix'
import { useRoleActions } from './use-role-actions'
import { useRoleDescription } from './use-role-description'

const routeApi = getRouteApi('/_app/roles/$roleId')

const sameSet = (a: Set<Permission>, b: readonly Permission[]) =>
  a.size === b.length && b.every((p) => a.has(p))

export function RoleDetailsPage() {
  const { t } = useTranslation()
  const describe = useRoleDescription()
  const { localized, number } = useLocale()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const { roleId } = routeApi.useParams()
  const canEdit = usePermission('roles.edit')
  const query = useRole(roleId)
  const save = useUpdateRolePermissions()
  const { actionsFor, openEdit, dialogs } = useRoleActions({
    onDeleted: () => void navigate({ to: '/roles' }),
  })

  const role = query.data
  const serverPermissions = useMemo(() => role?.permissions ?? [], [role?.permissions])
  const [draft, setDraft] = useState<Set<Permission>>(() => new Set(serverPermissions))
  // Re-sync when the server copy changes (initial load, another role, after save, after a refetch).
  // Done during render — not in an effect — so there is never a frame where the draft looks dirty.
  const serverKey = `${role?.id ?? ''}:${[...serverPermissions].sort().join('|')}`
  const [syncedKey, setSyncedKey] = useState(serverKey)
  if (syncedKey !== serverKey) {
    setSyncedKey(serverKey)
    setDraft(new Set(serverPermissions))
  }

  const dirty = Boolean(role) && !sameSet(draft, serverPermissions)
  const changes = useMemo(() => {
    const server = new Set(serverPermissions)
    let n = 0
    draft.forEach((p) => !server.has(p) && n++)
    server.forEach((p) => !draft.has(p) && n++)
    return n
  }, [draft, serverPermissions])

  // Warn before leaving with unsaved changes (never block the lock screen / logout)
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  useBlocker({
    shouldBlockFn: async ({ next }) => {
      if (!dirtyRef.current) return false
      if (['/lock', '/login', '/pin'].some((p) => next.pathname.startsWith(p))) return false
      const discard = await confirm({
        title: t('common.discardTitle'),
        description: t('roles.matrix.unsavedDescription'),
        confirmLabel: t('common.discard'),
        destructive: true,
      })
      return !discard
    },
    enableBeforeUnload: () => dirtyRef.current,
  })

  if (query.isPending) {
    return (
      <div className="space-y-6" aria-busy>
        <Skeleton className="h-4 w-48" />
        <div className="flex items-center gap-4">
          <Skeleton className="size-12 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-52" />
            <Skeleton className="h-4 w-72" />
          </div>
        </div>
        <Skeleton className="h-[480px] rounded-xl" />
      </div>
    )
  }
  if (query.isError || !role) {
    const notFound = isApiError(query.error) && query.error.status === 404
    return notFound ? (
      <EmptyState
        icon={ShieldX}
        title={t('roles.notFoundTitle')}
        description={t('roles.notFoundDescription')}
        action={
          <Button variant="outline" asChild>
            <Link to="/roles">
              <ArrowLeft className="rtl:-scale-x-100" />
              {t('roles.backToRoles')}
            </Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    )
  }

  const isOwner = role.key === 'owner'
  const readOnly = isOwner || !canEdit
  const colors = ROLE_COLOR_CLASSES[role.color]

  return (
    <div className={cn(dirty && 'pb-20')}>
      <PageHeader
        breadcrumbs={[
          { label: t('nav.groups.administration') },
          { label: t('roles.title'), to: '/roles' },
          { label: localized(role) },
        ]}
        leading={
          <span className={cn('grid size-12 shrink-0 place-items-center rounded-xl', colors.soft)}>
            <ShieldCheck className="size-6" aria-hidden />
          </span>
        }
        title={
          <span className="flex items-center gap-3">
            <span className="truncate">{localized(role)}</span>
            {role.isSystem ? (
              <Badge variant="muted" className="gap-1">
                <Lock aria-hidden />
                {t('roles.system')}
              </Badge>
            ) : (
              <Badge variant="brand">{t('roles.custom')}</Badge>
            )}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {role.description && <span className="[unicode-bidi:plaintext]">{describe(role)}</span>}
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-3.5" aria-hidden />
              {t('roles.usersCount', { count: role.usersCount })}
            </span>
            <span className="num">
              {t('roles.permissionSummary', {
                granted: number(draft.size),
                total: number(ALL_PERMISSIONS.length),
              })}
            </span>
          </span>
        }
        actions={
          <>
            <RowActions
              actions={actionsFor(role)}
              label={t('roles.actionsFor', { name: localized(role) })}
            />
            <Can permission="roles.edit">
              <Button variant="outline" onClick={() => openEdit(role)}>
                <Pencil />
                {t('roles.actions.editDetails')}
              </Button>
            </Can>
          </>
        }
      />

      {readOnly && (
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-info/25 bg-info/5 px-4 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
          <p>{isOwner ? t('roles.matrix.ownerLocked') : t('roles.matrix.readOnly')}</p>
        </div>
      )}
      {!readOnly && <p className="mb-3 text-sm text-muted-foreground">{t('roles.matrix.hint')}</p>}

      <PermissionMatrix value={draft} onChange={setDraft} readOnly={readOnly} />

      {dirty && (
        <div
          role="region"
          aria-label={t('roles.matrix.unsaved')}
          className="fixed inset-x-0 bottom-6 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-xl border bg-popover p-2 ps-4 shadow-elevated animate-in fade-in-0 slide-in-from-bottom-4"
        >
          <span className="flex items-center gap-2 text-sm font-medium">
            <span className="size-2 animate-pulse rounded-full bg-warning" aria-hidden />
            {t('roles.matrix.changes', { count: changes })}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDraft(new Set(serverPermissions))}
            disabled={save.isPending}
          >
            <RotateCcw />
            {t('common.discard')}
          </Button>
          <Button
            size="sm"
            loading={save.isPending}
            onClick={() =>
              save.mutate({ id: role.id, permissions: ALL_PERMISSIONS.filter((p) => draft.has(p)) })
            }
          >
            <Save />
            {t('common.saveChanges')}
          </Button>
        </div>
      )}
      {dialogs}
    </div>
  )
}
