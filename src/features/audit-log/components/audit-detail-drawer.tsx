import { Link } from '@tanstack/react-router'
import { ArrowRight, Clock, FileDiff, Globe, MapPin, Monitor, Tag } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { UserAvatar } from '@/components/shared/user-avatar'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import type { AuditLog } from '../schemas/audit.schema'
import { AuditActionBadge, AuditModuleLabel } from './audit-action-badge'
import { AuditValueView, humanizeField } from './audit-value'

function MetaRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Clock
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <dt className="w-24 shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm">{children}</dd>
    </div>
  )
}

export function AuditDetailDrawer({
  entry,
  onClose,
}: {
  entry: AuditLog | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const canViewUsers = usePermission('users.view')
  const { data: branches } = useBranchOptions()
  const branch = entry?.branchId ? branches?.find((b) => b.id === entry.branchId) : undefined

  const showBefore = entry?.action !== 'created'
  const showAfter = entry?.action !== 'deleted'
  const fieldLabel = (field: string) =>
    t(`audit.fields.${field}`, { defaultValue: humanizeField(field) })

  return (
    <Sheet open={Boolean(entry)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-xl">
        {entry && (
          <>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2">
                <AuditActionBadge action={entry.action} />
                <span className="text-muted-foreground">·</span>
                <AuditModuleLabel module={entry.module} />
              </div>
              <SheetTitle className="pt-1">
                {entry.record?.label ?? t(`audit.actions.${entry.action}`)}
              </SheetTitle>
              <SheetDescription>
                {t('audit.summary', {
                  user: entry.actor.name,
                  action: t(`audit.actions.${entry.action}`),
                  time: locale.relative(entry.createdAt),
                })}
              </SheetDescription>
            </SheetHeader>

            <SheetBody className="space-y-6">
              <dl className="divide-y rounded-lg border px-4">
                <MetaRow icon={Clock} label={t('audit.columns.dateTime')}>
                  <span className="num">{locale.dateTime(entry.createdAt)}</span>
                  <span className="ms-2 text-xs text-muted-foreground">
                    ({t('common.dubaiTime')})
                  </span>
                </MetaRow>
                <MetaRow icon={Tag} label={t('audit.columns.user')}>
                  <span className="flex items-center gap-2">
                    <UserAvatar name={entry.actor.name} src={entry.actor.avatarUrl} size="xs" />
                    {canViewUsers ? (
                      <Link
                        to="/users/$userId"
                        params={{ userId: entry.actor.id }}
                        className="font-medium hover:text-primary hover:underline"
                        onClick={onClose}
                      >
                        {entry.actor.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{entry.actor.name}</span>
                    )}
                  </span>
                </MetaRow>
                {entry.record && (
                  <MetaRow icon={FileDiff} label={t('audit.columns.record')}>
                    <div>{entry.record.label}</div>
                    <div className="ltr-content font-mono text-xs text-muted-foreground">
                      {entry.record.id}
                    </div>
                  </MetaRow>
                )}
                <MetaRow icon={MapPin} label={t('audit.columns.branch')}>
                  {branch ? (
                    locale.localized(branch)
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </MetaRow>
                <MetaRow icon={Globe} label={t('audit.columns.ip')}>
                  <span className="ltr-content font-mono text-xs">{entry.ip}</span>
                </MetaRow>
                <MetaRow icon={Monitor} label={t('audit.userAgent')}>
                  <span className="ltr-content block break-all font-mono text-xs text-muted-foreground">
                    {entry.userAgent}
                  </span>
                </MetaRow>
              </dl>

              <section aria-labelledby="audit-changes">
                <h3
                  id="audit-changes"
                  className="mb-2 flex items-center gap-2 text-sm font-semibold"
                >
                  {t('audit.changes')}
                  {entry.changes.length > 0 && (
                    <span className="rounded-md bg-muted px-1.5 text-xs font-medium text-muted-foreground">
                      {entry.changes.length}
                    </span>
                  )}
                </h3>
                {entry.changes.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                    {t('audit.noChanges')}
                  </p>
                ) : (
                  <div className="overflow-hidden rounded-lg border">
                    <table className="w-full table-fixed text-sm">
                      <thead className="bg-muted/50 text-xs text-muted-foreground">
                        <tr>
                          <th scope="col" className="w-[28%] px-3 py-2 text-start font-medium">
                            {t('audit.field')}
                          </th>
                          {showBefore && (
                            <th scope="col" className="px-3 py-2 text-start font-medium">
                              {t('audit.before')}
                            </th>
                          )}
                          {showBefore && showAfter && <th className="w-6" aria-hidden />}
                          {showAfter && (
                            <th scope="col" className="px-3 py-2 text-start font-medium">
                              {t('audit.after')}
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {entry.changes.map((change) => (
                          <tr key={change.field} className="align-top">
                            <th scope="row" className="px-3 py-2.5 text-start font-medium">
                              {fieldLabel(change.field)}
                            </th>
                            {showBefore && (
                              <td className="px-3 py-2">
                                <AuditValueView
                                  value={change.before}
                                  formatDate={locale.dateTime}
                                  className={cn(
                                    'inline-block rounded px-1.5 py-0.5',
                                    change.before !== null &&
                                      'bg-destructive/10 text-destructive line-through decoration-destructive/40',
                                  )}
                                />
                              </td>
                            )}
                            {showBefore && showAfter && (
                              <td className="py-2.5 text-muted-foreground" aria-hidden>
                                <ArrowRight className="size-3.5 rtl:-scale-x-100" />
                              </td>
                            )}
                            {showAfter && (
                              <td className="px-3 py-2">
                                <AuditValueView
                                  value={change.after}
                                  formatDate={locale.dateTime}
                                  className={cn(
                                    'inline-block rounded px-1.5 py-0.5',
                                    change.after !== null && 'bg-success/10 text-success',
                                  )}
                                />
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
