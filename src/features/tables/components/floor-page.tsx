import { Link } from '@tanstack/react-router'
import { LayoutGrid, List, PencilRuler, Receipt, Bell } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Can } from '@/components/shared/can'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useFloor } from '@/features/orders/api/use-ops'
import { useOpsBranchId } from '@/features/orders/api/use-ops-branch'
import { useOrderEvents } from '@/features/orders/api/use-order-events'
import { LiveServiceCta } from '@/features/orders/components/live-service'
import { chime } from '@/features/orders/lib/chime'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { useNow } from '@/hooks/use-now'
import { cn } from '@/lib/utils'
import { minutesSince, TABLE_STATUS_STYLE } from '../lib/table-status'
import { TABLE_STATUSES, type TableStatus, type TableView } from '../schemas/table.schema'
import { FloorCanvas, FloorLegend } from './floor-canvas'
import { TableSheet } from './table-sheet'

const ALL = 'all'

export function FloorPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('tables.title'))
  const floor = useFloor()
  const branchId = useOpsBranchId()
  const now = useNow(30_000).getTime()
  const [view, setView] = useState<'floor' | 'list'>('floor')
  const [areaId, setAreaId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useOrderEvents((events) => {
    const calls = events.filter((e) => e.type === 'tableCall' && !e.data.done && !e.data.byStaff)
    if (calls.length === 0) return
    chime('call')
    for (const call of calls)
      toast.info(
        t(`tables.toast.${call.data.type === 'bill' ? 'billCall' : 'waiterCall'}`, {
          number: call.tableNumber,
        }),
        {
          icon:
            call.data.type === 'bill' ? (
              <Receipt className="size-4" />
            ) : (
              <Bell className="size-4" />
            ),
        },
      )
  })

  const selected = floor.data?.tables.find((tb) => tb.id === selectedId) ?? null
  const area = areaId ?? floor.data?.areas[0]?.id
  const areaTables = useMemo(
    () => floor.data?.tables.filter((tb) => tb.areaId === area) ?? [],
    [floor.data, area],
  )

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('tables.title')}
        description={t('tables.description')}
        actions={
          <>
            <div className="flex rounded-xl border p-1" role="group" aria-label={t('tables.view')}>
              <Button
                size="sm"
                variant={view === 'floor' ? 'soft' : 'ghost'}
                aria-pressed={view === 'floor'}
                onClick={() => setView('floor')}
                className="h-10"
              >
                <LayoutGrid />
                {t('tables.floorView')}
              </Button>
              <Button
                size="sm"
                variant={view === 'list' ? 'soft' : 'ghost'}
                aria-pressed={view === 'list'}
                onClick={() => setView('list')}
                className="h-10"
                data-testid="tables-list-toggle"
              >
                <List />
                {t('tables.listView')}
              </Button>
            </div>
            <Can permission="tables.create">
              <Button asChild size="lg" variant="outline">
                <Link to="/tables/editor" data-testid="tables-edit-layout">
                  <PencilRuler />
                  {t('tables.editLayout')}
                </Link>
              </Button>
            </Can>
          </>
        }
      />

      {/* Closed with every table free: offer the demo action (mock API only) */}
      {floor.data && floor.data.tables.every((tb) => tb.orderIds.length === 0) && (
        <LiveServiceCta branchId={branchId} layout="banner" />
      )}

      {floor.isError && !floor.data ? (
        <ErrorState
          error={floor.error}
          onRetry={() => void floor.refetch()}
          retrying={floor.isFetching}
        />
      ) : !floor.data ? (
        <div className="space-y-3">
          <Skeleton className="h-11 w-72 rounded-xl" />
          <Skeleton className="aspect-[1000/640] w-full rounded-2xl" />
        </div>
      ) : floor.data.tables.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title={t('tables.empty.title')}
          description={t('tables.empty.description')}
          action={
            <Can permission="tables.create">
              <Button asChild>
                <Link to="/tables/editor">{t('tables.editLayout')}</Link>
              </Button>
            </Can>
          }
        />
      ) : view === 'floor' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <AreaTabs
              areas={floor.data.areas}
              value={area}
              onChange={setAreaId}
              tables={floor.data.tables}
            />
            <FloorLegend tables={areaTables} />
          </div>
          <FloorCanvas tables={areaTables} now={now} onSelect={(tb) => setSelectedId(tb.id)} />
        </div>
      ) : (
        <TablesList
          tables={floor.data.tables}
          areas={floor.data.areas}
          now={now}
          onSelect={(tb) => setSelectedId(tb.id)}
        />
      )}

      {selected && <TableSheet table={selected} onClose={() => setSelectedId(null)} />}
    </div>
  )
}

export function AreaTabs({
  areas,
  value,
  onChange,
  tables,
}: {
  areas: { id: string; nameEn: string; nameAr: string }[]
  value: string | undefined
  onChange: (id: string) => void
  tables: TableView[]
}) {
  const { localized } = useLocale()
  return (
    <div className="flex gap-2 overflow-x-auto" role="tablist">
      {areas.map((a) => {
        const calls = tables.filter((tb) => tb.areaId === a.id && tb.call).length
        return (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={a.id === value}
            onClick={() => onChange(a.id)}
            className={cn(
              'relative h-12 shrink-0 rounded-xl border px-5 text-sm font-semibold transition',
              a.id === value
                ? 'border-primary bg-primary/10 text-primary'
                : 'bg-card hover:bg-muted',
            )}
            data-testid="area-tab"
          >
            {localized(a)}
            {calls > 0 && (
              <span className="absolute -end-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-info text-[10px] font-bold text-info-foreground">
                {calls}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function TablesList({
  tables,
  areas,
  now,
  onSelect,
}: {
  tables: TableView[]
  areas: { id: string; nameEn: string; nameAr: string }[]
  now: number
  onSelect: (table: TableView) => void
}) {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const [status, setStatus] = useState<TableStatus | typeof ALL>(ALL)
  const [area, setArea] = useState<string>(ALL)
  const [waiter, setWaiter] = useState<string>(ALL)
  const waiters = useMemo(() => {
    const map = new Map<string, string>()
    for (const tb of tables) if (tb.waiter) map.set(tb.waiter.id, tb.waiter.name)
    return [...map].sort((a, b) => a[1].localeCompare(b[1]))
  }, [tables])
  const areaName = (id: string) => {
    const a = areas.find((x) => x.id === id)
    return a ? localized(a) : ''
  }
  const rows = tables
    .filter(
      (tb) =>
        (status === ALL || tb.status === status) &&
        (area === ALL || tb.areaId === area) &&
        (waiter === ALL || tb.waiter?.id === waiter),
    )
    .sort((a, b) => a.number - b.number)

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <Select value={status} onValueChange={(v) => setStatus(v as TableStatus | typeof ALL)}>
          <SelectTrigger className="h-12" aria-label={t('tables.filters.status')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('tables.filters.allStatuses')}</SelectItem>
            {TABLE_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {t(`tables.status.${s}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={area} onValueChange={setArea}>
          <SelectTrigger className="h-12" aria-label={t('tables.filters.area')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('tables.filters.allAreas')}</SelectItem>
            {areas.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {localized(a)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={waiter} onValueChange={setWaiter}>
          <SelectTrigger className="h-12" aria-label={t('tables.filters.waiter')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('tables.filters.allWaiters')}</SelectItem>
            {waiters.map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {rows.length === 0 ? (
        <EmptyState compact title={t('tables.empty.filtered')} />
      ) : (
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3" data-testid="tables-list">
          {rows.map((tb) => {
            const style = TABLE_STATUS_STYLE[tb.status]
            const seated = tb.orderIds.length > 0
            return (
              <li key={tb.id}>
                <button
                  type="button"
                  onClick={() => onSelect(tb)}
                  className="flex min-h-16 w-full items-center gap-3 rounded-2xl border bg-card p-3 text-start transition hover:bg-muted/60 active:scale-[.99]"
                >
                  <span
                    className={cn(
                      'relative grid size-12 shrink-0 place-items-center rounded-xl border-2 text-lg font-bold',
                      style.surface,
                    )}
                  >
                    {tb.number}
                    {tb.call && (
                      <span className="absolute -end-1 -top-1 size-3 animate-ping rounded-full bg-info motion-reduce:animate-none" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <span className={cn('size-2 rounded-full', style.dot)} />
                      {t(`tables.status.${tb.status}`)}
                      {tb.call && (
                        <span className="text-info">· {t(`tables.call.${tb.call.type}`)}</span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {areaName(tb.areaId)}
                      {seated &&
                        ` · ${t('tables.guestsCount', { count: tb.guests })} · ${t('tables.minutes', { count: minutesSince(tb.openedAt, now) })}`}
                      {tb.waiter && ` · ${tb.waiter.name}`}
                    </span>
                  </span>
                  {seated && (
                    <span className="shrink-0 font-semibold tabular-nums">
                      {currency(tb.billAmount)}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
