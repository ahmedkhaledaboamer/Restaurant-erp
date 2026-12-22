import { CloudOff, RefreshCw } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { queryClient } from '@/app/query-client'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/errors'
import i18n from '@/lib/i18n'
import { network } from '@/lib/network'
import { cn } from '@/lib/utils'
import { isApiError, opsApi } from '@/services/api'
import { opsKeys } from '../api/ops-keys'
import { offlineQueue, type QueuedAction, useOfflineQueue } from '../lib/offline-queue'

export function useOnline() {
  return useSyncExternalStore(network.subscribe, network.isOnline)
}

const RETRY_MS = 10_000

function send(action: QueuedAction) {
  switch (action.kind) {
    case 'createOrder':
      return opsApi.createOrder(action.payload)
    case 'addItems':
      return opsApi.addItems(action.orderId, action.payload)
    case 'pay':
      return opsApi.pay(action.orderId, action.payload)
  }
}

let flushing = false

/**
 * Replays the outbox in order. Network/server errors stop the run (tried again later);
 * an action the server rejects is dropped and reported to the cashier.
 */
export async function flushOfflineQueue() {
  if (flushing || !network.isOnline() || offlineQueue.list().length === 0) return
  flushing = true
  let synced = 0
  const touched = new Set<string>()
  try {
    for (const action of [...offlineQueue.list()]) {
      try {
        await send(action)
        await offlineQueue.remove(action.id)
        touched.add(action.orderId)
        synced++
      } catch (error) {
        if (isApiError(error) && (error.status === 0 || error.status >= 500)) break
        await offlineQueue.remove(action.id)
        toast.error(
          i18n.t('ops.offline.failed', {
            order: action.orderLabel,
            message: getErrorMessage(error),
          }),
        )
      }
    }
  } finally {
    flushing = false
  }
  if (synced > 0) {
    toast.success(i18n.t('ops.offline.synced', { count: synced }))
    touched.forEach((id) => queryClient.removeQueries({ queryKey: opsKeys.order(id), exact: true }))
    void queryClient.invalidateQueries({ queryKey: opsKeys.all })
  }
}

/** Mounted once in the staff shell: drains the outbox on reconnect, then every 10 s. */
export function OfflineSync() {
  const online = useOnline()
  const pending = useOfflineQueue().length

  useEffect(() => {
    if (online && pending > 0) void flushOfflineQueue()
  }, [online, pending])

  useEffect(() => {
    if (pending === 0) return
    const id = setInterval(() => void flushOfflineQueue(), RETRY_MS)
    return () => clearInterval(id)
  }, [pending])

  return null
}

/** "Offline — 3 orders pending sync" (or "Syncing…" once back online). */
export function OfflineBanner({ className }: { className?: string }) {
  const { t } = useTranslation()
  const online = useOnline()
  const pending = useOfflineQueue()
  const [busy, setBusy] = useState(false)

  if (online && pending.length === 0) return null
  const orders = new Set(pending.map((a) => a.orderId)).size
  return (
    <div
      role="status"
      className={cn(
        'flex min-h-10 items-center gap-3 px-4 py-1.5 text-sm font-medium',
        online ? 'bg-info/15 text-info' : 'bg-warning/20 text-foreground',
        className,
      )}
    >
      <CloudOff className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        {online
          ? t('ops.offline.syncing', { count: orders })
          : t('ops.offline.banner', { count: orders })}
      </span>
      {online && pending.length > 0 && (
        <Button
          size="sm"
          variant="outline"
          loading={busy}
          onClick={async () => {
            setBusy(true)
            await flushOfflineQueue()
            setBusy(false)
          }}
        >
          <RefreshCw />
          {t('ops.offline.retry')}
        </Button>
      )}
    </div>
  )
}
