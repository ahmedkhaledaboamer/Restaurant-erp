import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import {
  ExternalLink,
  Maximize,
  Minimize,
  Settings2,
  Undo2,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { LogoMark } from '@/components/shared/logo'
import { LanguageSwitcher } from '@/components/layout/preference-toggles'
import { UserMenu } from '@/components/layout/user-menu'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useKdsBoard } from '@/features/orders/api/use-ops'
import { useOpsBranchId } from '@/features/orders/api/use-ops-branch'
import { useOrderEvents } from '@/features/orders/api/use-order-events'
import { LiveServiceCta } from '@/features/orders/components/live-service'
import { chime, unlockChime } from '@/features/orders/lib/chime'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { useNow } from '@/hooks/use-now'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { useKdsActions } from '../api/use-kds'
import { useKdsPrefs } from '../lib/kds-prefs'
import {
  KDS_STATIONS,
  KDS_VIEWS,
  timerTone,
  type KdsPrefs,
  type KdsStation,
  type KdsTicket,
  type KdsTicketItem,
  type KdsView,
} from '../schemas/kds.schema'
import { KdsSettingsDialog } from './kds-settings-dialog'
import { nextItemStatus, TicketCard } from './ticket-card'

const route = getRouteApi('/_app/kds')

interface UndoEntry {
  ticketId: string
  orderNumber: string
  station: KdsStation
}

const TICKET_MIN = 272
const TICKET_NARROWEST = 200
const GAP = 12

/**
 * How many ticket columns fit the board. Tickets are dealt into columns in order (oldest
 * first, left to right), so a tall ticket never leaves a hole under its shorter neighbours.
 */
function useTicketColumns(setting: KdsPrefs['columns']) {
  const [width, setWidth] = useState(0)
  const observer = useRef<ResizeObserver | null>(null)
  const ref = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect()
    if (!el) return
    observer.current = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.current.observe(el)
  }, [])
  const fit = (min: number) => Math.max(1, Math.floor((width + GAP) / (min + GAP)))
  const count = !width
    ? 1
    : setting === 'auto'
      ? fit(TICKET_MIN)
      : Math.min(setting, fit(TICKET_NARROWEST))
  return { ref, count }
}

/** Kitchen display: full screen, dark by default, one station per screen. */
export function KdsPage() {
  const { t } = useTranslation()
  const { clock } = useLocale()
  const search = route.useSearch()
  const navigate = useNavigate()
  const [prefs, updatePrefs] = useKdsPrefs()
  const station = search.station ?? prefs.station
  const view = search.view ?? prefs.view
  useDocumentTitle(`${t('kds.title')} · ${t(`kds.station.${station}`)}`)
  const board = useKdsBoard(station, view)
  const actions = useKdsActions(station, view)
  const canEdit = usePermission('kds.edit')
  const canBump = usePermission('kds.bump')
  const now = useNow(1000).getTime()
  const columns = useTicketColumns(prefs.columns)
  const branchId = useOpsBranchId()
  const { connected } = useOrderEvents()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [undo, setUndo] = useState<UndoEntry[]>([])
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const [fullscreen, setFullscreen] = useState(false)

  // The kitchen screen is dark by default, whatever the rest of the app uses
  useEffect(() => {
    const root = document.documentElement
    const hadDark = root.classList.contains('dark')
    root.classList.toggle('dark', prefs.theme === 'dark')
    return () => {
      root.classList.toggle('dark', hadDark)
    }
  }, [prefs.theme])

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  // New tickets: chime and flash for a few seconds (the first load is silent)
  const known = useRef<{ key: string; ids: Set<string> } | null>(null)
  useEffect(() => {
    if (!board.data || board.isPlaceholderData || view !== 'kitchen') return
    const key = `${station}|${view}`
    const ids = new Set(board.data.tickets.map((tk) => tk.id))
    const previous = known.current
    known.current = { key, ids }
    if (!previous || previous.key !== key) return
    const added = [...ids].filter((id) => !previous.ids.has(id))
    if (added.length === 0) return
    if (prefs.sound) chime('ticket')
    setFresh((s) => new Set([...s, ...added]))
    // Not cleared on the next refresh: the flash always runs its full length
    setTimeout(() => setFresh((s) => new Set([...s].filter((id) => !added.includes(id)))), 6000)
  }, [board.data, board.isPlaceholderData, station, view, prefs.sound])

  const select = (patch: { station?: KdsStation; view?: KdsView }) => {
    updatePrefs(patch)
    void navigate({
      to: '/kds',
      search: { station: patch.station ?? station, view: patch.view ?? view },
      replace: true,
    })
  }

  const onItem = useCallback(
    (ticket: KdsTicket, item: KdsTicketItem) => {
      const status = nextItemStatus(item.status)
      if (!status) return
      navigator.vibrate?.(8)
      actions.itemStatus.mutate({ orderId: ticket.orderId, itemId: item.id, status })
    },
    [actions.itemStatus],
  )
  const onBump = useCallback(
    (ticket: KdsTicket) => {
      actions.bump.mutate(ticket, {
        onSuccess: () =>
          setUndo((u) => [
            ...u.slice(-9),
            { ticketId: ticket.id, orderNumber: ticket.orderNumber, station },
          ]),
      })
    },
    [actions.bump, station],
  )
  const onServe = useCallback((ticket: KdsTicket) => actions.serve.mutate(ticket), [actions.serve])
  const onRecall = useCallback(
    (ticket: KdsTicket) =>
      actions.recall.mutate(ticket.id, {
        onSuccess: () => toast.success(t('kds.recalled', { number: ticket.orderNumber })),
      }),
    [actions.recall, t],
  )
  const undoLast = () => {
    const last = undo.at(-1)
    if (!last) return
    actions.recall.mutate(last.ticketId, {
      onSuccess: () => {
        setUndo((u) => u.slice(0, -1))
        toast.success(t('kds.recalled', { number: last.orderNumber }))
      },
    })
  }

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen?.().catch(() => undefined)
  }
  const openWindow = () => {
    window.open(
      `/kds?station=${station}&view=${view}`,
      `kds-${station}-${view}`,
      'popup,width=1280,height=800',
    )
  }

  const tickets = board.data?.tickets ?? []
  const late = tickets.filter(
    (tk) =>
      timerTone((now - new Date(tk.sentAt).getTime()) / 60_000, tk.prepMinutes, prefs) === 'late',
  ).length

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-background text-foreground"
      onPointerDown={unlockChime}
      data-testid="kds-page"
    >
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b px-2 py-2 sm:px-3">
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
        <div
          className="flex gap-1 overflow-x-auto rounded-xl bg-muted p-1"
          role="radiogroup"
          aria-label={t('kds.stationLabel')}
        >
          {KDS_STATIONS.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={s === station}
              onClick={() => select({ station: s })}
              className={cn(
                'h-11 shrink-0 rounded-lg px-4 text-sm font-bold transition',
                s === station
                  ? 'bg-primary text-primary-foreground shadow'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              data-testid={`kds-station-${s}`}
            >
              {t(`kds.station.${s}`)}
            </button>
          ))}
        </div>
        <div
          className="flex gap-1 rounded-xl bg-muted p-1"
          role="radiogroup"
          aria-label={t('kds.viewLabel')}
        >
          {KDS_VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={v === view}
              onClick={() => select({ view: v })}
              className={cn(
                'h-11 rounded-lg px-4 text-sm font-bold transition',
                v === view
                  ? 'bg-background text-foreground shadow'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              data-testid={`kds-view-${v}`}
            >
              {t(`kds.view.${v}`)}
            </button>
          ))}
        </div>
        <div className="ms-auto flex items-center gap-1">
          <span className="hidden items-center gap-3 px-2 text-sm font-semibold tabular-nums md:flex">
            <span>{t('kds.count', { count: tickets.length })}</span>
            {late > 0 && <span className="text-destructive">{t('kds.late', { count: late })}</span>}
            <span className="text-lg">{clock(new Date(now))}</span>
          </span>
          <span
            className={cn(
              'grid size-10 place-items-center',
              connected ? 'text-success' : 'text-destructive',
            )}
            title={connected ? t('kds.live') : t('kds.reconnecting')}
          >
            {connected ? <Wifi className="size-5" /> : <WifiOff className="size-5" />}
            <span className="sr-only">{connected ? t('kds.live') : t('kds.reconnecting')}</span>
          </span>
          {canBump && view === 'kitchen' && (
            <Button
              variant="outline"
              size="lg"
              disabled={undo.length === 0 || actions.recall.isPending}
              onClick={undoLast}
              data-testid="kds-undo"
            >
              <Undo2 />
              <span className="hidden sm:inline">
                {undo.length > 0
                  ? t('kds.undoNumber', { number: undo.at(-1)!.orderNumber })
                  : t('kds.undo')}
              </span>
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="size-12"
            aria-label={prefs.sound ? t('kds.mute') : t('kds.unmute')}
            aria-pressed={prefs.sound}
            onClick={() => {
              unlockChime()
              updatePrefs({ sound: !prefs.sound })
            }}
          >
            {prefs.sound ? <Volume2 /> : <VolumeX />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-12"
            aria-label={t('kds.settings.title')}
            onClick={() => setSettingsOpen(true)}
          >
            <Settings2 />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hidden size-12 sm:inline-flex"
            aria-label={t('kds.openWindow')}
            onClick={openWindow}
          >
            <ExternalLink />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-12"
            aria-label={fullscreen ? t('kds.exitFullscreen') : t('kds.fullscreen')}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize /> : <Maximize />}
          </Button>
          <LanguageSwitcher />
          <UserMenu />
        </div>
      </header>

      <main
        ref={columns.ref}
        className="min-h-0 flex-1 overflow-y-auto p-3"
        aria-live="polite"
        aria-busy={board.isFetching}
      >
        {board.isError && !board.data ? (
          <ErrorState
            error={board.error}
            onRetry={() => void board.refetch()}
            retrying={board.isFetching}
          />
        ) : !board.data ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-72 rounded-2xl" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <EmptyState
            icon={UtensilsCrossed}
            title={t(`kds.empty.${view}.title`)}
            description={t(`kds.empty.${view}.description`)}
            action={view === 'kitchen' && <LiveServiceCta branchId={branchId} />}
          />
        ) : (
          <div className="flex items-start gap-3">
            {Array.from({ length: columns.count }, (_, column) => (
              <div key={column} className="flex min-w-0 flex-1 flex-col gap-3">
                {tickets
                  .filter((_, i) => i % columns.count === column)
                  .map((ticket) => (
                    <TicketCard
                      key={ticket.id}
                      ticket={ticket}
                      view={view}
                      now={now}
                      prefs={prefs}
                      fresh={fresh.has(ticket.id)}
                      canEdit={canEdit}
                      canBump={canBump}
                      onItem={onItem}
                      onBump={onBump}
                      onServe={onServe}
                      onRecall={onRecall}
                    />
                  ))}
              </div>
            ))}
          </div>
        )}
      </main>

      {settingsOpen && (
        <KdsSettingsDialog
          prefs={prefs}
          onChange={updatePrefs}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  )
}
