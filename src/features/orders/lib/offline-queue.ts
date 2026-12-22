/**
 * Offline outbox for the POS: new orders, added items and payments made without a connection
 * are kept in IndexedDB and replayed in order once the device is back online. Every request
 * carries a client id, so a replay that already reached the server is never applied twice.
 */
import { createStore, del, set, values } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import type { OrderListRow } from '../schemas/ops.schema'
import type { CreateOrderRequest, NewItem, PayRequest } from '../schemas/order.schema'

interface QueuedBase {
  id: string
  orderId: string
  /** Number shown to staff until the server assigns the real one */
  orderLabel: string
  createdAt: string
  /** Optimistic copy of the order after this action (shown while pending) */
  preview: OrderListRow
}

export type QueuedAction =
  | (QueuedBase & { kind: 'createOrder'; payload: CreateOrderRequest })
  | (QueuedBase & {
      kind: 'addItems'
      payload: { batchId: string; items: NewItem[]; send: boolean }
    })
  | (QueuedBase & { kind: 'pay'; payload: PayRequest })

const store = typeof indexedDB === 'undefined' ? null : createStore('apex-aora-pos', 'outbox')

let queue: QueuedAction[] = []
let loaded = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

async function load() {
  if (loaded || !store) return
  loaded = true
  try {
    const saved = await values<QueuedAction>(store)
    queue = saved.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    notify()
  } catch {
    /* private mode without IndexedDB: the queue lives in memory only */
  }
}
void load()

export const offlineQueue = {
  list: () => queue,
  async add(action: QueuedAction) {
    queue = [...queue, action]
    notify()
    if (store) await set(action.id, action, store).catch(() => undefined)
  },
  async remove(id: string) {
    queue = queue.filter((a) => a.id !== id)
    notify()
    if (store) await del(id, store).catch(() => undefined)
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

/** The pending actions (re-renders when the outbox changes). */
export function useOfflineQueue() {
  return useSyncExternalStore(offlineQueue.subscribe, offlineQueue.list)
}

/** The latest optimistic copy of an order still waiting to sync, if any. */
export function pendingPreview(orderId: string): OrderListRow | null {
  for (let i = queue.length - 1; i >= 0; i--)
    if (queue[i]!.orderId === orderId) return queue[i]!.preview
  return null
}

/** Orders with at least one action waiting to sync. */
export const pendingOrderIds = (actions: QueuedAction[]) => new Set(actions.map((a) => a.orderId))
