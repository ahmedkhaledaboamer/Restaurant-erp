import { Link } from '@tanstack/react-router'
import { History, KeyRound, Lock, Mail, MapPin, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppSelector } from '@/app/hooks'
import { PageHeader } from '@/components/shared/page-header'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLockScreen } from '@/hooks/use-lock-screen'
import { useAuditLogs } from '@/features/audit-log/api/use-audit'
import { AuditActionBadge } from '@/features/audit-log/components/audit-action-badge'
import { RoleBadge } from '@/features/roles/components/role-badge'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { InfoRow } from '@/features/users/components/user-info-list'
import { useLocale } from '@/hooks/use-locale'
import { ALL_PERMISSIONS } from '@/lib/modules'

/** The signed-in user's own account (read-only) and recent activity. */
export function ProfilePage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const user = useAppSelector((s) => s.auth.user)
  const permissions = useAppSelector((s) => s.auth.permissions)
  const method = useAppSelector((s) => s.auth.method)
  const lock = useLockScreen()
  const branches = useBranchOptions()
  const activity = useAuditLogs({
    page: 1,
    pageSize: 8,
    sort: [{ id: 'createdAt', desc: true }],
    filters: { user: user ? [user.id] : [] },
  })
  if (!user) return null

  const branchNames = user.branchIds.map((id) => {
    const b = branches.data?.find((x) => x.id === id)
    return b ? locale.localized(b) : id
  })

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: t('profile.title') }]}
        leading={
          <UserAvatar name={user.name} src={user.avatarUrl} size="xl" className="size-16 text-lg" />
        }
        title={user.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <RoleBadge color={user.roleColor} name={locale.roleName(user)} />
            <span className="ltr-content">{user.email}</span>
          </span>
        }
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/settings/preferences">
                <SlidersHorizontal />
                {t('topbar.preferences')}
              </Link>
            </Button>
            <Button variant="outline" onClick={lock}>
              <Lock />
              {t('topbar.lock')}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t('profile.account')}</CardTitle>
            <CardDescription>{t('profile.accountDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y">
              <InfoRow icon={Mail} label={t('users.fields.email')}>
                <span className="ltr-content break-all">{user.email}</span>
              </InfoRow>
              <InfoRow icon={ShieldCheck} label={t('users.fields.role')}>
                {locale.roleName(user)}
                <span className="num ms-2 text-xs font-normal text-muted-foreground">
                  {t('roles.permissionSummary', {
                    granted: locale.number(permissions.length),
                    total: locale.number(ALL_PERMISSIONS.length),
                  })}
                </span>
              </InfoRow>
              <InfoRow icon={MapPin} label={t('users.fields.branches')}>
                {branches.isPending ? (
                  <Skeleton className="h-5 w-40" />
                ) : (
                  <span className="flex flex-wrap gap-1.5">
                    {branchNames.map((name) => (
                      <Badge key={name} variant="outline" className="font-normal">
                        {name}
                      </Badge>
                    ))}
                  </span>
                )}
              </InfoRow>
              <InfoRow icon={KeyRound} label={t('profile.signInMethod')}>
                {method === 'pin' ? t('profile.methodPin') : t('profile.methodPassword')}
              </InfoRow>
            </dl>
            <p className="mt-4 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              {t('profile.managedByAdmin')}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="size-4 text-muted-foreground" aria-hidden />
              {t('profile.activity')}
            </CardTitle>
            <CardDescription>{t('profile.activityDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            {activity.isPending ? (
              <div className="space-y-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-full" />
                ))}
              </div>
            ) : activity.isError ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t('errors.loadFailedTitle')}
              </p>
            ) : activity.data.data.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t('users.noActivity')}
              </p>
            ) : (
              <ol className="divide-y">
                {activity.data.data.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3 py-2.5">
                    <AuditActionBadge action={entry.action} />
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {entry.record?.label ?? t(`nav.${entry.module}`)}
                      <span className="ms-2 text-xs text-muted-foreground">
                        · {t(`nav.${entry.module}`)}
                      </span>
                    </span>
                    <time
                      dateTime={entry.createdAt}
                      title={locale.dateTime(entry.createdAt)}
                      className="shrink-0 text-xs text-muted-foreground"
                    >
                      {locale.relative(entry.createdAt)}
                    </time>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
