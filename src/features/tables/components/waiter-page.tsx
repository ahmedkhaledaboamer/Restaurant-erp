import { Link, useNavigate } from '@tanstack/react-router'
import {
  Bell,
  BellRing,
  CheckCheck,
  HandPlatter,
  Inbox,
  LayoutGrid,
  Plus,
  Receipt,
  ShoppingBag,
  Users,
  UtensilsCrossed,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppSelector } from '@/app/hooks'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { LogoMark } from '@/components/shared/logo'
import { LanguageSwitcher, ThemeToggle } from '@/components/layout/preference-toggles'
import { UserMenu } from '@/components/layout/user-menu'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useFloor, useWaiterInbox } from '@/features/orders/api/use-ops'
import { useOrderEvents } from '@/features/orders/api/use-order-events'
import { chime, unlockChime } from '@/features/orders/lib/chime'
import { OfflineBanner } from '@/features/orders/components/offline-sync'
import type { WaiterNotification } from '@/features/orders/schemas/ops.schema'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { useNow } from '@/hooks/use-now'
import { cn } from '@/lib/utils'
import { useInboxActions } from '../api/use-tables'
import { minutesSince, TABLE_STATUS_STYLE } from '../lib/table-status'
import type { TableView } from '../schemas/table.schema'
import { FloorCanvas, FloorLegend } from './floor-canvas'
import { AreaTabs } from './floor-page'
import { TableSheet } from './table-sheet'

type Tab = 'mine' | 'floor' | 'inbox'

/** Waiter mode: my tables, free tables, take orders, request bills and a notifications inbox. */
export function WaiterPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('waiter.title'))
  const me = useAppSelector((s) => s.auth.user)
  const floor = useFloor()
  const inbox = useWaiterInbox()
  const now = useNow(30_000).getTime()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('mine')
  const [areaId, setAreaId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [onlyMine, setOnlyMine] = useState(true)

  useOrderEvents()

  const tables = useMemo(() => floor.data?.tables ?? [], [floor.data])
  const mine = useMemo(
    () =>
      tables
        .filter((tb) => tb.waiter?.id === me?.id && tb.orderIds.length > 0)
        .sort((a, b) => Number(Boolean(b.call)) - Number(Boolean(a.call)) || a.number - b.number),
    [tables, me?.id],
  )
  const free = tables.filter((tb) => tb.status === 'available').sort((a, b) => a.number - b.number)
  const myTableIds = useMemo(() => new Set(mine.map((tb) => tb.id)), [mine])
  // "Mine" = my tables, plus calls from tables nobody serves yet
  const isMine = (n: WaiterNotification) => {
    if (!n.tableId) return true
    const table = tables.find((tb) => tb.id === n.tableId)
    return !table?.waiter || table.waiter.id === me?.id
  }
  const notifications = (inbox.data ?? []).filter((n) => !onlyMine || isMine(n))
  const open = notifications.filter((n) => !n.done)

  // Chime + toast for notifications that were not there on the previous refresh
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!inbox.data) return
    const ids = inbox.data.filter((n) => !n.done).map((n) => n.id)
    const previous = seen.current
    seen.current = new Set(ids)
    if (!previous) return
    const fresh = inbox.data.filter((n) => !n.done && !previous.has(n.id))
    if (fresh.length === 0) return
    chime(fresh.some((n) => n.kind === 'ready') ? 'ready' : 'call')
    navigator.vibrate?.([60, 40, 60])
    for (const n of fresh.slice(0, 3)) toast.info(notificationTitle(t, n), { id: n.id })
  }, [inbox.data, t])

  const selected = tables.find((tb) => tb.id === selectedId) ?? null
  const area = areaId ?? floor.data?.areas[0]?.id

  return (
    <div className="flex h-full min-h-0 flex-col bg-muted/30" onPointerDown={unlockChime}>
      <header className="flex min-h-16 shrink-0 items-center gap-2 border-b bg-background px-2 py-2 sm:px-4">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="size-12 shrink-0"
          aria-label={t('pos.exit')}
        >
          <Link to="/">
            <LogoMark className="size-8" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold">{t('waiter.title')}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {t('waiter.summary', { count: mine.length })}
          </p>
        </div>
        <LanguageSwitcher />
        <ThemeToggle className="hidden sm:inline-flex" />
        <UserMenu />
      </header>
      <OfflineBanner />

      <nav
        className="flex shrink-0 gap-1 border-b bg-background p-2"
        role="tablist"
        aria-label={t('waiter.title')}
      >
        {(
          [
            ['mine', Users, t('waiter.tabs.mine'), mine.length],
            ['floor', LayoutGrid, t('waiter.tabs.floor'), free.length],
            ['inbox', Inbox, t('waiter.tabs.inbox'), open.length],
          ] as const
        ).map(([key, Icon, label, count]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              'flex h-12 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition',
              tab === key
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted',
            )}
            data-testid={`waiter-tab-${key}`}
          >
            <Icon className="size-4" />
            {label}
            {count > 0 && (
              <span
                className={cn(
                  'min-w-5 rounded-full px-1.5 text-xs tabular-nums',
                  key === 'inbox'
                    ? 'bg-destructive text-destructive-foreground'
                    : 'bg-background/25',
                )}
              >
                {count}
              </span>
            )}
          </button>
        ))}
      </nav>

      <main className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {floor.isError && !floor.data ? (
          <ErrorState
            error={floor.error}
            onRetry={() => void floor.refetch()}
            retrying={floor.isFetching}
          />
        ) : !floor.data ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-32 rounded-2xl" />
            ))}
          </div>
        ) : tab === 'mine' ? (
          <div className="space-y-6">
            {mine.length === 0 ? (
              <EmptyState
                compact
                icon={HandPlatter}
                title={t('waiter.empty.title')}
                description={t('waiter.empty.description')}
              />
            ) : (
              <ul
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                data-testid="waiter-my-tables"
              >
                {mine.map((tb) => (
                  <li key={tb.id}>
                    <MyTableCard table={tb} now={now} onOpen={() => setSelectedId(tb.id)} />
                  </li>
                ))}
              </ul>
            )}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">
                  {t('waiter.freeTables', { count: free.length })}
                </h2>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => void navigate({ to: '/pos', search: { from: 'waiter' } })}
                >
                  <ShoppingBag />
                  {t('waiter.takeaway')}
                </Button>
              </div>
              {free.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('waiter.noFreeTables')}</p>
              ) : (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-10">
                  {free.map((tb) => (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() =>
                        void navigate({ to: '/pos', search: { tableId: tb.id, from: 'waiter' } })
                      }
                      className={cn(
                        'flex min-h-16 flex-col items-center justify-center rounded-xl border-2 transition active:scale-95',
                        TABLE_STATUS_STYLE.available.surface,
                      )}
                      data-testid="waiter-free-table"
                    >
                      <span className="sr-only">{t('waiter.startAt', { number: tb.number })}</span>
                      <span aria-hidden className="text-lg font-bold">
                        {tb.number}
                      </span>
                      <span className="flex items-center gap-1 text-[11px] font-medium">
                        <Plus className="size-3 text-success" aria-hidden />
                        {t('tables.seats', { count: tb.seats })}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : tab === 'floor' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <AreaTabs
                areas={floor.data.areas}
                value={area}
                onChange={setAreaId}
                tables={tables}
              />
              <FloorLegend tables={tables.filter((tb) => tb.areaId === area)} />
            </div>
            <FloorCanvas
              tables={tables.filter((tb) => tb.areaId === area)}
              now={now}
              highlight={
                mine.length > 0 ? new Set([...myTableIds, ...free.map((tb) => tb.id)]) : undefined
              }
              onSelect={(tb) => setSelectedId(tb.id)}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border bg-card px-4">
              <span className="text-sm font-medium">{t('waiter.onlyMine')}</span>
              <Switch checked={onlyMine} onCheckedChange={setOnlyMine} />
            </label>
            {inbox.isError && !inbox.data ? (
              <ErrorState
                compact
                error={inbox.error}
                onRetry={() => void inbox.refetch()}
                retrying={inbox.isFetching}
              />
            ) : !inbox.data ? (
              <Skeleton className="h-24 rounded-2xl" />
            ) : notifications.length === 0 ? (
              <EmptyState compact icon={CheckCheck} title={t('waiter.inboxEmpty')} />
            ) : (
              <ul className="space-y-2" data-testid="waiter-inbox">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <NotificationCard
                      notification={n}
                      onOpenTable={n.tableId ? () => setSelectedId(n.tableId) : undefined}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </main>

      {selected && (
        <TableSheet table={selected} from="waiter" onClose={() => setSelectedId(null)} />
      )}
    </div>
  )
}

function notificationTitle(t: TFunction, n: WaiterNotification) {
  const table = n.tableNumber ?? '—'
  if (n.kind === 'ready') return t('waiter.notification.ready', { table })
  if (n.kind === 'bill') return t('waiter.notification.bill', { table })
  return t('waiter.notification.waiter', { table })
}

function MyTableCard({
  table,
  now,
  onOpen,
}: {
  table: TableView
  now: number
  onOpen: () => void
}) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const style = TABLE_STATUS_STYLE[table.status]
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'relative flex w-full flex-col gap-3 rounded-2xl border-2 bg-card p-4 text-start shadow-sm transition active:scale-[.99]',
        table.call ? 'border-info' : 'border-transparent',
      )}
      data-testid="waiter-table"
    >
      {table.call && (
        <span className="absolute end-3 top-3 flex items-center gap-1 rounded-full bg-info px-2 py-1 text-xs font-semibold text-info-foreground">
          <span className="size-2 animate-ping rounded-full bg-info-foreground motion-reduce:animate-none" />
          {t(`tables.call.${table.call.type}`)}
        </span>
      )}
      <span className="flex items-center gap-3">
        <span
          className={cn(
            'grid size-14 place-items-center rounded-xl border-2 text-2xl font-bold',
            style.surface,
          )}
        >
          {table.number}
        </span>
        <span className="min-w-0">
          <span className={cn('block text-sm font-semibold', style.text)}>
            {t(`tables.status.${table.status}`)}
          </span>
          <span className="block text-xs text-muted-foreground">
            {t('tables.guestsCount', { count: table.guests })} ·{' '}
            {t('tables.minutes', { count: minutesSince(table.openedAt, now) })}
          </span>
        </span>
      </span>
      <span className="flex items-center justify-between gap-2">
        <span className="text-lg font-bold tabular-nums">{currency(table.billAmount)}</span>
        {table.itemsReady > 0 && (
          <Badge variant="success" className="gap-1">
            <HandPlatter className="size-3.5" />
            {t('waiter.readyCount', { count: table.itemsReady })}
          </Badge>
        )}
      </span>
    </button>
  )
}

function NotificationCard({
  notification: n,
  onOpenTable,
}: {
  notification: WaiterNotification
  onOpenTable?: () => void
}) {
  const { t } = useTranslation()
  const { localized, relative } = useLocale()
  const { done, served } = useInboxActions()
  const Icon =
    n.kind === 'ready' ? UtensilsCrossed : n.kind === 'bill' ? Receipt : n.done ? Bell : BellRing
  const round = n.kind === 'ready' ? Number(n.id.split('~')[2]) : 0
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-2xl border bg-card p-3',
        n.done && 'opacity-60',
        !n.done && n.kind === 'ready' && 'border-success/50',
        !n.done && n.kind !== 'ready' && 'border-info/50',
      )}
      data-testid="waiter-notification"
    >
      <span
        className={cn(
          'grid size-12 shrink-0 place-items-center rounded-xl',
          n.kind === 'ready' ? 'bg-success/15 text-success' : 'bg-info/15 text-info',
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{notificationTitle(t, n)}</p>
        <p className="text-xs text-muted-foreground">
          {relative(n.at)}
          {n.orderNumber && ` · #${n.orderNumber}`}
          {n.done && ` · ${t('waiter.handled')}`}
        </p>
        {n.items.length > 0 && (
          <p className="mt-1 text-sm">
            {n.items.map((i) => `${i.quantity}× ${localized(i)}`).join(' · ')}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
        {onOpenTable && (
          <Button variant="ghost" size="lg" onClick={onOpenTable}>
            {t('waiter.openTable')}
          </Button>
        )}
        {!n.done &&
          (n.kind === 'ready' ? (
            <Button
              size="lg"
              loading={served.isPending && served.variables?.orderId === n.orderId}
              onClick={() => served.mutate({ orderId: n.orderId!, round })}
              data-testid="waiter-served"
            >
              {t('tables.actions.served')}
            </Button>
          ) : (
            <Button
              size="lg"
              loading={done.isPending && done.variables === n.id}
              onClick={() => done.mutate(n.id)}
              data-testid="waiter-done"
            >
              {t('tables.actions.acknowledge')}
            </Button>
          ))}
      </div>
    </div>
  )
}
