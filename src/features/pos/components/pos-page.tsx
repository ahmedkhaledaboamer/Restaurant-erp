import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  ArrowRight,
  History,
  Search,
  ShoppingCart,
  UtensilsCrossed,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ErrorState } from '@/components/shared/empty-state'
import { LogoMark } from '@/components/shared/logo'
import { LanguageSwitcher, ThemeToggle } from '@/components/layout/preference-toggles'
import { UserMenu } from '@/components/layout/user-menu'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Skeleton } from '@/components/ui/skeleton'
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import { useActiveOrders, useFloor, useOpsMenu, useOrder } from '@/features/orders/api/use-ops'
import { useOrderEvents } from '@/features/orders/api/use-order-events'
import { useOpsBranchId } from '@/features/orders/api/use-ops-branch'
import { ORDER_TYPE_ICON } from '@/features/orders/components/order-badges'
import { OfflineBanner, useOnline } from '@/features/orders/components/offline-sync'
import type { OpsMenu } from '@/features/orders/schemas/ops.schema'
import {
  AGGREGATORS,
  type OrderSource,
  type PosOrderType,
} from '@/features/orders/schemas/order.schema'
import { usePrintPreview } from '@/features/receipts/components/print-preview-dialog'
import { ShiftBar } from '@/features/shifts/components/shift-bar'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { useMediaQuery } from '@/hooks/use-media-query'
import { usePermission } from '@/hooks/use-permission'
import { network } from '@/lib/network'
import { cn } from '@/lib/utils'
import { useActor, usePosActions } from '../api/use-pos-actions'
import { usePosShortcuts } from '../hooks/use-pos-shortcuts'
import { useFavorites } from '../lib/favorites'
import { initialPosState, posReducer } from '../lib/pos-state'
import { previewOrder } from '../lib/preview-order'
import { ALL, CategoryRail, FAVORITES } from './category-rail'
import { DiscountDialog } from './discount-dialog'
import { ItemGrid, needsOptions } from './item-grid'
import { LineDialog } from './line-dialog'
import { ModifierDialog } from './modifier-dialog'
import { OrderPanel } from './order-panel'
import { OrderSetupDialog, POS_TYPES } from './order-setup-dialog'
import { PaymentDialog } from './payment/payment-dialog'
import { type PosDialog, PosContext, type PosContextValue } from './pos-context'
import { RecallSheet } from './recall-sheet'
import { CancelOrderDialog, ShortcutsDialog, TileMenuDialog } from './small-dialogs'

const route = getRouteApi('/_app/pos')

export function PosPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('pos.title'))
  const menu = useOpsMenu()

  if (menu.isError && !menu.data)
    return (
      <div className="grid flex-1 place-items-center">
        <ErrorState error={menu.error} onRetry={() => menu.refetch()} />
      </div>
    )
  if (!menu.data) return <PosSkeleton />
  return <PosScreen menu={menu.data} />
}

function PosSkeleton() {
  return (
    <div className="flex flex-1 flex-col" aria-busy="true">
      <div className="flex h-16 items-center gap-3 border-b px-3">
        <Skeleton className="h-12 w-12 rounded-xl" />
        <Skeleton className="h-12 w-96 rounded-xl" />
        <Skeleton className="ms-auto h-12 w-56 rounded-xl" />
      </div>
      <div className="flex flex-1">
        <div className="w-44 space-y-2 border-e p-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-12 rounded-xl" />
          ))}
        </div>
        <div className="grid flex-1 grid-cols-4 content-start gap-2 p-3">
          {Array.from({ length: 16 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <div className="hidden w-[400px] border-s p-3 lg:block">
          <Skeleton className="h-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

const matches = (item: MenuItem, q: string) =>
  item.code.startsWith(q) || item.nameEn.toLowerCase().includes(q) || item.nameAr.includes(q)

function PosScreen({ menu }: { menu: OpsMenu }) {
  const { t } = useTranslation()
  const { isRtl, localized } = useLocale()
  const search = route.useSearch()
  const navigate = useNavigate()
  const branchId = useOpsBranchId()
  const actor = useActor()
  const canPay = usePermission('pos.pay')
  const online = useOnline()
  const landscape = useMediaQuery('(min-width: 1024px) and (orientation: landscape)')
  // Every order-type label fits only on wide screens; below that only the active one shows
  const wide = useMediaQuery('(min-width: 1600px)')
  const defaultSource: OrderSource = canPay ? 'pos' : 'waiter'
  const [state, dispatch] = useReducer(posReducer, undefined, () =>
    initialPosState(canPay ? 'takeaway' : 'dine_in', defaultSource),
  )
  const [dialog, setDialog] = useState<PosDialog | null>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(FAVORITES)
  const [tab, setTab] = useState<'menu' | 'order'>('menu')
  const searchRef = useRef<HTMLInputElement>(null)
  const savedQuery = useOrder(state.orderId)
  const saved = state.orderId ? (savedQuery.data ?? null) : null
  const active = useActiveOrders()
  const floor = useFloor()
  const print = usePrintPreview()
  const fromWaiter = search.from === 'waiter'

  const actions = usePosActions({ state, dispatch, menu, order: saved })

  // Live: new online orders and storefront rounds
  useOrderEvents((events) => {
    for (const e of events)
      if (
        e.type === 'created' &&
        e.data.source &&
        e.data.source !== 'pos' &&
        e.data.source !== 'waiter'
      )
        toast.info(
          t('pos.toast.newOnline', {
            number: e.orderNumber,
            source: t(`ops.source.${String(e.data.source)}`),
          }),
        )
  })

  const order = useMemo(
    () => previewOrder({ base: saved, state, menu, branchId: branchId ?? '', actor }),
    [saved, state, menu, branchId, actor],
  )

  /* ─── Menu data ─── */
  const popular = useMemo(
    () =>
      [...menu.items]
        .sort((a, b) => b.popularity - a.popularity)
        .slice(0, 12)
        .map((i) => i.id),
    [menu.items],
  )
  const favs = useFavorites(popular)
  const categoryIndex = useMemo(
    () => new Map(menu.categories.map((c, i) => [c.id, i])),
    [menu.categories],
  )
  const q = query.trim().toLowerCase()
  const items = useMemo(() => {
    if (q) return menu.items.filter((i) => matches(i, q))
    if (category === FAVORITES)
      return favs.favorites
        .map((id) => menu.items.find((i) => i.id === id))
        .filter((i): i is MenuItem => Boolean(i))
    if (category === ALL) return menu.items
    return menu.items.filter((i) => i.categoryId === category)
  }, [q, category, menu.items, favs.favorites])
  const counts = useMemo(() => {
    const c: Record<string, number> = {
      [FAVORITES]: favs.favorites.length,
      [ALL]: menu.items.length,
    }
    for (const i of menu.items) c[i.categoryId] = (c[i.categoryId] ?? 0) + 1
    return c
  }, [menu.items, favs.favorites])

  /* ─── Actions ─── */
  const addItem = useCallback(
    (item: MenuItem) => {
      if (!item.isAvailable) {
        toast.error(t('pos.toast.itemSoldOut', { item: localized(item) }))
        return
      }
      if (needsOptions(item)) {
        setDialog({ kind: 'modifier', itemId: item.id })
        return
      }
      dispatch({
        type: 'add',
        line: {
          itemId: item.id,
          sizeId: null,
          modifiers: {},
          quantity: 1,
          note: '',
          allergy: false,
          discount: null,
        },
      })
      navigator.vibrate?.(8)
    },
    [localized, t],
  )

  const newOrder = useCallback(() => {
    dispatch({
      type: 'reset',
      orderType: canPay ? state.setup.type : 'dine_in',
      source: state.setup.type === 'aggregator' ? state.setup.source : defaultSource,
    })
    setDialog(null)
    setTab('menu')
    if (search.orderId || search.tableId)
      void navigate({ to: '/pos', search: { from: search.from } })
  }, [canPay, state.setup.type, state.setup.source, defaultSource, search, navigate])

  const openOrder = useCallback((orderId: string) => {
    dispatch({ type: 'open', orderId })
    setTab('order')
  }, [])

  // Once an opened order loads, the ticket takes its type, table, guests and customer
  const synced = useRef<string | null>(null)
  useEffect(() => {
    if (!saved || saved.id !== state.orderId || synced.current === saved.id) return
    synced.current = saved.id
    dispatch({ type: 'attach', order: saved, keepLines: true })
  }, [saved, state.orderId])

  // Deep links: /pos?orderId=… (recall) and /pos?tableId=… (tap a table on the floor)
  const handledLink = useRef<string | null>(null)
  useEffect(() => {
    const key = `${search.orderId ?? ''}|${search.tableId ?? ''}`
    if (handledLink.current === key) return
    if (search.orderId) {
      handledLink.current = key
      openOrder(search.orderId)
      return
    }
    if (search.tableId && floor.data) {
      handledLink.current = key
      const table = floor.data.tables.find((tb) => tb.id === search.tableId)
      if (!table) return
      if (table.orderIds[0]) openOrder(table.orderIds[0])
      else {
        dispatch({ type: 'reset', orderType: 'dine_in', source: defaultSource })
        dispatch({
          type: 'setup',
          patch: {
            type: 'dine_in',
            tableId: table.id,
            tableNumber: table.number,
            guests: table.reservation?.guests ?? Math.min(2, table.seats),
          },
        })
      }
    }
  }, [search.orderId, search.tableId, floor.data, openOrder, defaultSource])

  const ensureReady = useCallback(() => {
    if (state.orderId) return true
    const { setup } = state
    let problem: string | null = null
    if (setup.type === 'dine_in' && !setup.tableId) problem = 'pos.toast.needTable'
    if (
      setup.type === 'delivery' &&
      (!setup.customer?.phone || !setup.address?.zoneId || !setup.address?.building)
    )
      problem = 'pos.toast.needCustomer'
    if (setup.type === 'aggregator' && !setup.aggregatorRef.trim())
      problem = 'pos.toast.needReference'
    if (problem) {
      toast.warning(t(problem))
      setDialog({ kind: 'setup' })
      return false
    }
    return true
  }, [state, t])

  const run = useCallback(
    async (action: 'send' | 'hold' | 'pay' | 'bill') => {
      if (actions.busy) return
      const hasNew = state.lines.length > 0
      if (!state.orderId && !hasNew) {
        if (action === 'hold' || action === 'send') toast.info(t('pos.toast.emptyTicket'))
        return
      }
      if (!ensureReady()) return
      try {
        if (action === 'send') {
          const result = await actions.save.mutateAsync({ send: true })
          toast.success(
            result.tableNumber != null
              ? t('pos.toast.sentTable', { table: result.tableNumber })
              : t('pos.toast.sent', { number: result.number }),
          )
          // Waiter mode: back to "my tables" once the order is in the kitchen
          if (fromWaiter) void navigate({ to: '/waiter' })
          else if (result.type === 'dine_in' && canPay) newOrder()
          else dispatch({ type: 'attach', order: result })
          return
        }
        if (action === 'hold') {
          let result =
            hasNew || !state.orderId ? await actions.save.mutateAsync({ send: false }) : saved!
          if (!result.heldAt && result.status !== 'paid' && !result.offline)
            result = await actions.hold(result.id)
          toast.success(t('pos.toast.held', { number: result.number }))
          newOrder()
          return
        }
        const result = hasNew || !saved ? await actions.save.mutateAsync({ send: false }) : saved
        dispatch({ type: 'attach', order: result })
        if (action === 'pay') setDialog({ kind: 'pay', orderId: result.id })
        else print.open({ kind: 'receipt', order: result })
      } catch {
        /* errors are toasted by the mutation */
      }
    },
    [
      actions,
      state.lines.length,
      state.orderId,
      saved,
      ensureReady,
      t,
      canPay,
      newOrder,
      print,
      fromWaiter,
      navigate,
    ],
  )

  const setType = (type: PosOrderType) => {
    if (state.orderId) {
      toast.info(t('pos.toast.typeLocked'))
      return
    }
    dispatch({
      type: 'setup',
      patch: {
        type,
        source:
          type === 'aggregator' ? AGGREGATORS[0] : type === 'delivery' ? 'phone' : defaultSource,
      },
    })
    if (type !== 'takeaway') setDialog({ kind: 'setup' })
  }

  const ctx: PosContextValue = {
    state,
    dispatch,
    menu,
    saved,
    order,
    actions,
    canPay,
    pending: actions.busy,
    dialog,
    openDialog: setDialog,
    ensureReady,
    run,
    newOrder,
    openOrder,
    searchRef,
  }

  usePosShortcuts({ ctx, setType })

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setQuery('')
      e.currentTarget.blur()
    }
    if (e.key === 'Enter') {
      const exact = menu.items.find((i) => i.code === q)
      const pick = exact ?? (items.length === 1 ? items[0] : undefined)
      if (pick) {
        addItem(pick)
        setQuery('')
      }
    }
  }

  const heldCount = active.data?.filter((o) => o.heldAt).length ?? 0
  const Back = isRtl ? ArrowRight : ArrowLeft
  const modifierItem =
    dialog?.kind === 'modifier' ? menu.items.find((i) => i.id === dialog.itemId) : undefined
  const editingLine =
    dialog?.kind === 'modifier' && dialog.lineKey
      ? state.lines.find((l) => l.key === dialog.lineKey)
      : undefined
  const tileItem =
    dialog?.kind === 'tile' ? menu.items.find((i) => i.id === dialog.itemId) : undefined

  const menuArea = (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {!landscape && (
        <CategoryRail
          categories={menu.categories}
          counts={counts}
          value={q ? '' : category}
          onChange={(c) => {
            setQuery('')
            setCategory(c)
          }}
          orientation="horizontal"
        />
      )}
      <ItemGrid
        items={items}
        categoryIndex={categoryIndex}
        favorites={favs.favorites}
        onAdd={addItem}
        onMenu={(item) => setDialog({ kind: 'tile', itemId: item.id })}
      />
    </div>
  )

  return (
    <PosContext.Provider value={ctx}>
      <div className="flex min-h-0 flex-1 flex-col" data-testid="pos">
        {/* Top bar */}
        <header className="flex min-h-16 shrink-0 items-center gap-2 border-b bg-background px-2 py-2 sm:px-3">
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="size-12 shrink-0"
            aria-label={t(fromWaiter ? 'pos.backToWaiter' : 'pos.exit')}
          >
            <Link to={fromWaiter ? '/waiter' : '/'}>
              {fromWaiter ? <Back /> : <LogoMark className="size-8" />}
            </Link>
          </Button>
          <div
            className="flex shrink-0 gap-1 rounded-xl bg-muted p-1"
            role="radiogroup"
            aria-label={t('pos.setup.type')}
          >
            {POS_TYPES.filter((type) => canPay || type === 'dine_in' || type === 'takeaway').map(
              (type, i) => {
                const Icon = ORDER_TYPE_ICON[type]
                const on = state.setup.type === type
                return (
                  <button
                    key={type}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setType(type)}
                    title={`Alt+${i + 1}`}
                    className={cn(
                      'flex h-11 items-center gap-2 rounded-lg px-2.5 text-sm font-medium transition xl:px-3',
                      on
                        ? 'bg-background text-foreground shadow-soft'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                    data-testid={`pos-type-${type}`}
                  >
                    <Icon className="size-4" />
                    <span className={cn(!wide && !on && 'sr-only')}>{t(`ops.type.${type}`)}</span>
                  </button>
                )
              },
            )}
          </div>
          <div className="relative min-w-32 flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKey}
              placeholder={t('pos.search.placeholder')}
              aria-label={t('pos.search.label')}
              className="h-12 w-full rounded-xl border bg-card pe-16 ps-9 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              data-testid="pos-search"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute end-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground"
                aria-label={t('common.clear')}
              >
                <X className="size-4" />
              </button>
            ) : (
              <Kbd className="pointer-events-none absolute end-3 top-1/2 hidden -translate-y-1/2 sm:inline-flex">
                F2
              </Kbd>
            )}
          </div>
          <Button
            variant="outline"
            className="relative h-12 shrink-0"
            onClick={() => setDialog({ kind: 'recall' })}
          >
            <History />
            <span className="sr-only 2xl:not-sr-only">{t('pos.actions.recall')}</span>
            {heldCount > 0 && (
              <span className="absolute -end-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-warning text-[11px] font-bold text-warning-foreground">
                {heldCount}
              </span>
            )}
          </Button>
          <ShiftBar className="hidden shrink-0 md:flex" />
          <Button
            variant={online ? 'ghost' : 'destructive'}
            size="icon"
            className="size-12 shrink-0"
            onClick={() => {
              network.setSimulatedOffline(!network.isSimulatedOffline())
              toast.info(t(network.isSimulatedOffline() ? 'pos.offline.on' : 'pos.offline.off'))
            }}
            aria-label={t('pos.offline.toggle')}
            aria-pressed={!online}
            title={t('pos.offline.toggle')}
            data-testid="simulate-offline"
          >
            {online ? <Wifi /> : <WifiOff />}
          </Button>
          <div className="hidden items-center lg:flex">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
          <UserMenu />
        </header>
        <OfflineBanner />

        {/* Body */}
        {landscape ? (
          <div className="flex min-h-0 flex-1">
            <CategoryRail
              categories={menu.categories}
              counts={counts}
              value={q ? '' : category}
              onChange={(c) => {
                setQuery('')
                setCategory(c)
              }}
              orientation="vertical"
            />
            {menuArea}
            <OrderPanel className="w-[380px] shrink-0 border-s xl:w-[420px]" />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            {tab === 'menu' ? menuArea : <OrderPanel className="min-h-0 flex-1" />}
            <nav
              className="grid shrink-0 grid-cols-2 gap-2 border-t bg-background p-2"
              aria-label={t('pos.tabs.label')}
            >
              <Button
                variant={tab === 'menu' ? 'default' : 'outline'}
                size="xl"
                onClick={() => setTab('menu')}
              >
                <UtensilsCrossed />
                {t('pos.tabs.menu')}
              </Button>
              <Button
                variant={tab === 'order' ? 'default' : 'outline'}
                size="xl"
                onClick={() => setTab('order')}
                data-testid="pos-tab-order"
              >
                <ShoppingCart />
                {t('pos.tabs.order', { count: order.itemsCount })}
              </Button>
            </nav>
          </div>
        )}
      </div>

      {modifierItem && (
        <ModifierDialog
          item={modifierItem}
          fulfilment={order.fulfilment}
          initial={editingLine}
          onClose={() => setDialog(null)}
          onSubmit={(r) => {
            if (editingLine) dispatch({ type: 'update', key: editingLine.key, patch: r })
            else dispatch({ type: 'add', line: { itemId: modifierItem.id, discount: null, ...r } })
            setDialog(null)
          }}
        />
      )}
      {tileItem && (
        <TileMenuDialog
          item={tileItem}
          isFavorite={favs.isFavorite(tileItem.id)}
          onToggleFavorite={() => favs.toggle(tileItem.id)}
          onAddWithOptions={() => setDialog({ kind: 'modifier', itemId: tileItem.id })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'line' && (
        <LineDialog itemKey={dialog.key} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'setup' && <OrderSetupDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'discount' && (
        <DiscountDialog target={dialog.target} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'recall' && (
        <RecallSheet onPick={openOrder} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'cancel' && <CancelOrderDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'shortcuts' && <ShortcutsDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'pay' && (
        <PaymentDialog orderId={dialog.orderId} onClose={() => setDialog(null)} />
      )}
      {print.dialog}
    </PosContext.Provider>
  )
}
