/**
 * Everything the POS does to an order: save/send/hold (with the offline outbox), discounts,
 * voids, cancel, and 86'ing menu items. Sensitive actions go through `withApproval`.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type Dispatch, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppSelector } from '@/app/hooks'
import { opsKeys } from '@/features/orders/api/ops-keys'
import { notifyError, useSetOrderCache } from '@/features/orders/api/use-ops'
import { useOpsBranchId } from '@/features/orders/api/use-ops-branch'
import { withApproval } from '@/features/orders/lib/approval'
import { offlineQueue } from '@/features/orders/lib/offline-queue'
import type { OpsMenu, OrderListRow } from '@/features/orders/schemas/ops.schema'
import type {
  Actor,
  CreateOrderRequest,
  Discount,
  KitchenStatus,
  OrderItem,
  PayRequest,
} from '@/features/orders/schemas/order.schema'
import { useCurrentShift } from '@/features/shifts/api/use-shifts'
import { usePermission } from '@/hooks/use-permission'
import { broadcast } from '@/lib/broadcast'
import { network } from '@/lib/network'
import { isApiError, opsApi } from '@/services/api'
import { newKey, type PosAction, type PosState, toNewItem } from '../lib/pos-state'
import { offlineAddItems, offlineOrder, offlinePayment } from '../lib/preview-order'

export function useActor(): Actor | null {
  const user = useAppSelector((s) => s.auth.user)
  return user ? { id: user.id, name: user.name } : null
}

function unavailableMessage(error: unknown, menu: OpsMenu, lang: string) {
  if (!isApiError(error) || error.code !== 'ITEM_UNAVAILABLE') return null
  const items = (error.details?.items as { itemId: string }[] | undefined) ?? []
  return items
    .map((p) => menu.items.find((m) => m.id === p.itemId))
    .filter(Boolean)
    .map((m) => (lang === 'ar' ? m!.nameAr : m!.nameEn))
    .join('، ')
}

export function usePosActions({
  state,
  dispatch,
  menu,
  order,
}: {
  state: PosState
  dispatch: Dispatch<PosAction>
  menu: OpsMenu | undefined
  /** The saved order the ticket is attached to */
  order: OrderListRow | null | undefined
}) {
  const { t, i18n } = useTranslation()
  const qc = useQueryClient()
  const setCache = useSetOrderCache()
  const branchId = useOpsBranchId()
  const actor = useActor()
  const canPay = usePermission('pos.pay')
  const shift = useCurrentShift({ enabled: canPay })

  const refresh = useCallback(
    (saved: OrderListRow) => {
      qc.setQueryData(opsKeys.order(saved.id), saved)
      void qc.invalidateQueries({
        queryKey: opsKeys.live(),
        predicate: (q) => !(q.queryKey[2] === 'order' && q.queryKey[3] === saved.id),
      })
      void qc.invalidateQueries({ queryKey: opsKeys.reports() })
    },
    [qc],
  )

  /**
   * Saves the ticket: creates the order or adds the new lines to it. `send` puts the lines in
   * the kitchen now; otherwise they wait (held). Offline, the request goes to the outbox.
   */
  const save = useMutation({
    mutationFn: async ({ send }: { send: boolean }): Promise<OrderListRow> => {
      if (!menu || !branchId || !actor) throw new Error('POS not ready')
      const offline = !network.isOnline()

      // Existing order
      if (state.orderId && order) {
        if (state.lines.length === 0) {
          if (send) return opsApi.send(order.id)
          return order
        }
        const batchId = newKey('b')
        const items = state.lines.map(toNewItem)
        if (offline) {
          const preview = offlineAddItems(order, state.lines, batchId, menu, actor, send)
          await offlineQueue.add({
            id: batchId,
            kind: 'addItems',
            orderId: order.id,
            orderLabel: order.number,
            createdAt: new Date().toISOString(),
            preview,
            payload: { batchId, items, send },
          })
          return preview
        }
        return withApproval('discount', (approvalId) =>
          opsApi.addItems(order.id, { batchId, items, send, approvalId }),
        )
      }

      // New order
      const { setup } = state
      const clientId = newKey('ord_')
      const request: CreateOrderRequest = {
        clientId,
        branchId,
        type: setup.type,
        source: setup.source,
        aggregatorRef: setup.aggregatorRef.trim() || null,
        tableId: setup.type === 'dine_in' ? setup.tableId : null,
        guests: setup.guests,
        customer: setup.customer,
        address: setup.type === 'delivery' ? setup.address : null,
        driverId: setup.type === 'delivery' ? setup.driverId : null,
        notes: setup.notes,
        items: state.lines.map(toNewItem),
        discount: state.discount,
        send,
        approvalId: null,
      }
      if (offline) {
        const preview = offlineOrder({
          id: clientId,
          state,
          menu,
          branchId,
          actor,
          send,
          isWaiter: !canPay,
          shiftId: shift.data?.id ?? null,
        })
        await offlineQueue.add({
          id: clientId,
          kind: 'createOrder',
          orderId: clientId,
          orderLabel: preview.number,
          createdAt: preview.createdAt,
          preview,
          payload: { ...request, offline: true, createdAt: preview.createdAt },
        })
        return preview
      }
      try {
        return await withApproval('discount', (approvalId) =>
          opsApi.createOrder({ ...request, approvalId }),
        )
      } catch (error) {
        // Someone opened the table meanwhile: add these lines to its order instead
        const existing = isApiError(error) && error.code === 'TABLE_HAS_ORDER'
        const orderId = existing ? (error.details?.orderId as string | undefined) : undefined
        if (!orderId) throw error
        toast.info(t('pos.toast.joinedTable', { table: setup.tableNumber }))
        return withApproval('discount', (approvalId) =>
          opsApi.addItems(orderId, {
            batchId: clientId,
            items: request.items,
            send,
            approvalId,
          }),
        )
      }
    },
    onSuccess: (saved) => {
      if (saved.offline || !network.isOnline()) setCache(saved)
      else refresh(saved)
    },
    onError: (error) => {
      const names = menu ? unavailableMessage(error, menu, i18n.language) : null
      if (names) toast.error(t('pos.toast.unavailable', { items: names }))
      else notifyError(error)
    },
  })

  /** Saved-order actions (online only) */
  const act = useMutation({
    mutationFn: (run: () => Promise<OrderListRow>) => run(),
    onSuccess: refresh,
    onError: notifyError,
  })
  const run = (fn: () => Promise<OrderListRow>) => act.mutateAsync(fn)

  const availability = useMutation({
    mutationFn: ({ itemId, isAvailable }: { itemId: string; isAvailable: boolean }) =>
      opsApi.setAvailability(itemId, isAvailable),
    onMutate: ({ itemId, isAvailable }) => {
      qc.setQueryData<OpsMenu>(opsKeys.menu(), (m) =>
        m ? { ...m, items: m.items.map((i) => (i.id === itemId ? { ...i, isAvailable } : i)) } : m,
      )
    },
    onSuccess: (item) => {
      toast.success(
        t(item.isAvailable ? 'pos.toast.backOn' : 'pos.toast.soldOut', {
          item: i18n.language === 'ar' ? item.nameAr : item.nameEn,
        }),
      )
      // Open storefront tabs refresh their menu once the change is saved
      setTimeout(() => broadcast({ type: 'menuChanged' }), 400)
    },
    onError: (error) => {
      notifyError(error)
      void qc.invalidateQueries({ queryKey: opsKeys.menu() })
    },
  })

  const pay = useMutation({
    mutationFn: async ({ orderId, request }: { orderId: string; request: PayRequest }) => {
      const current = qc.getQueryData<OrderListRow>(opsKeys.order(orderId)) ?? order
      if (!network.isOnline() && current && menu && actor) {
        const preview = offlinePayment(current, request, menu, actor, shift.data?.id ?? null)
        await offlineQueue.add({
          id: request.clientId,
          kind: 'pay',
          orderId,
          orderLabel: current.number,
          createdAt: new Date().toISOString(),
          preview,
          payload: { ...request, offline: true, createdAt: new Date().toISOString() },
        })
        return preview
      }
      return opsApi.pay(orderId, request)
    },
    onSuccess: (saved) => {
      if (saved.offline || !network.isOnline()) setCache(saved)
      else refresh(saved)
    },
    onError: notifyError,
  })

  return {
    save,
    pay,
    availability,
    busy: save.isPending || act.isPending,
    send: (orderId: string) => run(() => opsApi.send(orderId)),
    hold: (orderId: string) => run(() => opsApi.hold(orderId)),
    resume: (orderId: string) => run(() => opsApi.resume(orderId)),
    orderDiscount: (orderId: string, discount: Discount | null) =>
      run(() => withApproval('discount', (id) => opsApi.discount(orderId, discount, id))),
    itemDiscount: (orderId: string, itemId: string, discount: Discount | null) =>
      run(() =>
        withApproval('discount', (id) => opsApi.itemDiscount(orderId, itemId, discount, id)),
      ),
    updateItem: (
      orderId: string,
      itemId: string,
      patch: Partial<Pick<OrderItem, 'quantity' | 'note' | 'allergy' | 'seat' | 'course'>>,
    ) => run(() => opsApi.updateItem(orderId, itemId, patch)),
    removeItem: (orderId: string, itemId: string) => run(() => opsApi.removeItem(orderId, itemId)),
    voidItem: (orderId: string, itemId: string, quantity: number, reason: string) =>
      run(() =>
        withApproval(
          'voidItem',
          (approvalId) => opsApi.voidItem(orderId, itemId, { quantity, reason, approvalId }),
          { always: true },
        ),
      ),
    itemStatus: (orderId: string, itemId: string, status: KitchenStatus) =>
      run(() => opsApi.itemStatus(orderId, itemId, status)),
    cancel: (orderId: string, reason: string, sent: boolean) =>
      run(() =>
        sent
          ? withApproval(
              'cancelOrder',
              (approvalId) => opsApi.cancel(orderId, reason, approvalId),
              {
                always: true,
              },
            )
          : opsApi.cancel(orderId, reason, null),
      ),
    dispatch,
  }
}

export type PosActions = ReturnType<typeof usePosActions>
