import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useItemHistory } from '../api/use-menu-admin'
import type { MenuChange } from '../schemas/menu-admin.schema'
import { Section } from './item-form-sections'

const show = (v: MenuChange['before']) =>
  v == null || v === '' ? '—' : Array.isArray(v) ? v.join(', ') || '—' : String(v)

/** Per-item change history, built from the audit log. */
export function ItemHistory({ itemId }: { itemId: string }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const query = useItemHistory(itemId)
  const fieldLabel = (field: string) => {
    const [head, ...rest] = field.split(' · ')
    const label = t(`bo.menu.historyFields.${head}`, { defaultValue: head })
    return rest.length ? `${label} · ${rest.join(' · ')}` : label
  }

  return (
    <Section title={t('bo.menu.editor.history')} description={t('bo.menu.editor.historyHint')}>
      {query.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState compact error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState compact icon={History} title={t('bo.menu.editor.noHistory')} />
      ) : (
        <ol className="relative space-y-4 border-s ps-5">
          {query.data.map((c) => (
            <li key={c.id} className="relative">
              <span className="absolute -start-[25px] top-1.5 size-2.5 rounded-full border-2 border-card bg-primary" />
              <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-medium">{c.actorName}</span>
                <span className="text-muted-foreground">
                  {t(`audit.actions.${c.action}`, { defaultValue: c.action })}
                </span>
                {c.field && <span className="font-medium">{fieldLabel(c.field)}</span>}
                <time className="text-xs text-muted-foreground" dateTime={c.createdAt}>
                  {f.dateTime(c.createdAt)}
                </time>
              </div>
              {c.field && (c.before != null || c.after != null) && (
                <div className="num mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-destructive line-through">
                    {show(c.before)}
                  </span>
                  <span aria-hidden>→</span>
                  <span className="rounded bg-success/10 px-1.5 py-0.5 text-success">
                    {show(c.after)}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}
