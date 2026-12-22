import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { type RowAction, RowActions } from '@/components/shared/data-table'
import { ErrorState } from '@/components/shared/empty-state'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { AuditActionBadge } from '@/features/audit-log/components/audit-action-badge'
import { useAuditLogs } from '@/features/audit-log/api/use-audit'
import { RoleBadge } from '@/features/roles/components/role-badge'
import { useLocale } from '@/hooks/use-locale'
import { useUser } from '../api/use-users'
import type { UserLookups } from '../api/use-user-lookups'
import type { User } from '../schemas/user.schema'
import { UserInfoList } from './user-info-list'
import { UserStatusBadge } from './user-status-badge'

function RecentActivity({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data, isPending, isError } = useAuditLogs({
    page: 1,
    pageSize: 5,
    sort: [{ id: 'createdAt', desc: true }],
    filters: { user: [userId] },
  })

  return (
    <section aria-labelledby="quick-view-activity" className="space-y-2">
      <h3 id="quick-view-activity" className="text-sm font-semibold">
        {t('users.recentActivity')}
      </h3>
      {isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : isError ? (
        <p className="text-sm text-muted-foreground">{t('errors.loadFailedTitle')}</p>
      ) : data.data.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
          {t('users.noActivity')}
        </p>
      ) : (
        <ol className="space-y-1">
          {data.data.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50"
            >
              <AuditActionBadge action={entry.action} />
              <span className="min-w-0 flex-1 truncate text-sm">
                {entry.record?.label ?? t(`nav.${entry.module}`)}
              </span>
              <time dateTime={entry.createdAt} className="shrink-0 text-xs text-muted-foreground">
                {locale.relative(entry.createdAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export function UserQuickView({
  userId,
  lookups,
  onClose,
  onEdit,
  getActions,
}: {
  userId: string | undefined
  lookups: UserLookups
  onClose: () => void
  onEdit: (user: User) => void
  getActions: (user: User) => RowAction[]
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const query = useUser(userId)
  const user = query.data
  const role = user ? lookups.roleById.get(user.roleId) : undefined

  return (
    <Sheet open={Boolean(userId)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-md">
        {!user ? (
          <>
            <SheetHeader>
              <SheetTitle className="sr-only">{t('users.quickView')}</SheetTitle>
              <SheetDescription className="sr-only">{t('users.quickView')}</SheetDescription>
              {query.isError ? null : (
                <div className="flex items-center gap-4">
                  <Skeleton className="size-14 rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-4 w-52" />
                  </div>
                </div>
              )}
            </SheetHeader>
            <SheetBody>
              {query.isError ? (
                <ErrorState
                  error={query.error}
                  onRetry={() => void query.refetch()}
                  retrying={query.isRefetching}
                  compact
                />
              ) : (
                <div className="space-y-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              )}
            </SheetBody>
          </>
        ) : (
          <>
            <SheetHeader className="gap-4">
              <div className="flex items-center gap-4">
                <UserAvatar
                  name={user.name}
                  src={user.avatarUrl}
                  size="lg"
                  status={user.status}
                  className="size-14"
                />
                <div className="min-w-0 space-y-1">
                  <SheetTitle className="truncate">{user.name}</SheetTitle>
                  <SheetDescription className="ltr-content truncate">{user.email}</SheetDescription>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {role && <RoleBadge color={role.color} name={locale.localized(role)} />}
                <UserStatusBadge status={user.status} />
              </div>
            </SheetHeader>
            <SheetBody className="space-y-6">
              <UserInfoList user={user} lookups={lookups} />
              <RecentActivity userId={user.id} />
            </SheetBody>
            <SheetFooter className="items-center sm:justify-between">
              <RowActions actions={getActions(user)} label={t('users.moreActions')} />
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="outline" asChild>
                  <Link to="/users/$userId" params={{ userId: user.id }}>
                    <ArrowUpRight className="rtl:-scale-x-100" />
                    {t('users.openProfile')}
                  </Link>
                </Button>
                <Can permission="users.edit">
                  <Button onClick={() => onEdit(user)}>
                    <Pencil />
                    {t('common.edit')}
                  </Button>
                </Can>
              </div>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
