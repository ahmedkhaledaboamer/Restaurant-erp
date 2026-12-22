/**
 * The order-event stream every operations screen listens to (POS, tables, waiter, KDS, orders).
 *
 * Transport: HTTP polling of `GET /ops/events?after=<cursor>` every 2.5 s. Switching to
 * WebSockets only means replacing `openTransport` below — subscribers, cache invalidation
 * and the hook's contract stay the same.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { queryClient } from '@/app/query-client'
import { shopKeys } from '@/features/customer-menu/api/use-menu'
import { network } from '@/lib/network'
import { opsApi } from '@/services/api'
import type { OrderEvent, OrderEventType } from '../schemas/order.schema'
import { opsKeys } from './ops-keys'
import { useOpsBranchId } from './use-ops-branch'

export type OrderEventsListener = (events: OrderEvent[]) => void

const POLL_MS = 2500

/* ─── Transport (the only part that knows how events arrive) ────────────── */

interface Transport {
  close: () => void
}

function openTransport(
  branchId: string | null,
  onEvents: (events: OrderEvent[]) => void,
  onStatus: (connected: boolean) => void,
): Transport {
  let cursor = 0
  let closed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined

  const tick = async () => {
    if (closed) return
    if (!network.isOnline()) {
      onStatus(false)
      timer = setTimeout(tick, POLL_MS)
      return
    }
    controller = new AbortController()
    try {
      const page = await opsApi.events(cursor, branchId, controller.signal)
      // The first call only returns the current cursor: screens load their own snapshot.
      if (cursor > 0 && page.events.length) onEvents(page.events)
      cursor = page.cursor
      onStatus(true)
    } catch (error) {
      if ((error as Error).name === 'AbortError') return
      onStatus(false)
    }
    if (!closed) timer = setTimeout(tick, document.hidden ? POLL_MS * 4 : POLL_MS)
  }
  void tick()

  return {
    close: () => {
      closed = true
      clearTimeout(timer)
      controller?.abort()
    },
  }
}

/* ─── Shared connection (one per tab, however many screens subscribe) ───── */

const listeners = new Set<OrderEventsListener>()
const statusListeners = new Set<() => void>()
let transport: Transport | null = null
let transportBranch: string | null | undefined
let connected = true

const MONEY_EVENTS: OrderEventType[] = ['created', 'paid', 'refunded', 'cancelled', 'itemVoided']

/** Refreshes the cached screens touched by a batch of events. */
function invalidateFor(events: OrderEvent[]) {
  void queryClient.invalidateQueries({ queryKey: opsKeys.live() })
  if (events.some((e) => MONEY_EVENTS.includes(e.type)))
    void queryClient.invalidateQueries({ queryKey: opsKeys.reports() })
  if (events.some((e) => e.type === 'itemAvailability')) {
    void queryClient.invalidateQueries({ queryKey: opsKeys.menu() })
    void queryClient.invalidateQueries({ queryKey: shopKeys.menu })
  }
}

function dispatch(events: OrderEvent[]) {
  invalidateFor(events)
  listeners.forEach((listener) => listener(events))
}

function setConnected(value: boolean) {
  if (connected === value) return
  connected = value
  statusListeners.forEach((l) => l())
}

function connect(branchId: string | null) {
  if (transport && transportBranch === branchId) return
  transport?.close()
  transportBranch = branchId
  transport = openTransport(branchId, dispatch, setConnected)
}

function release() {
  if (listeners.size > 0) return
  transport?.close()
  transport = null
  transportBranch = undefined
}

/**
 * Subscribes the screen to live order events (and keeps its cached data fresh).
 * `onEvents` receives each new batch — use it for sounds, toasts and flashes.
 */
export function useOrderEvents(onEvents?: OrderEventsListener) {
  const branchId = useOpsBranchId()
  const handler = useRef(onEvents)
  handler.current = onEvents

  useEffect(() => {
    const listener: OrderEventsListener = (events) => handler.current?.(events)
    listeners.add(listener)
    connect(branchId)
    return () => {
      listeners.delete(listener)
      // Let a remounting screen (route change) reuse the connection
      setTimeout(release, 0)
    }
  }, [branchId])

  const isConnected = useSyncExternalStore(
    (cb) => {
      statusListeners.add(cb)
      return () => statusListeners.delete(cb)
    },
    () => connected,
  )
  return { connected: isConnected }
}
