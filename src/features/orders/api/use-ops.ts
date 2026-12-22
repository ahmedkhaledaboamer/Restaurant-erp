/** Queries shared by the operations screens. */
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import type { KdsStation, KdsView } from '@/features/kds/schemas/kds.schema'
import { getErrorMessage } from '@/lib/errors'
import { type ListQuery, opsApi } from '@/services/api'
import { isApprovalCancelled } from '../lib/approval'
import { offlineQueue, pendingPreview } from '../lib/offline-queue'
import type { OrderListRow } from '../schemas/ops.schema'
import { opsKeys } from './ops-keys'
import { useOpsBranchId } from './use-ops-branch'

/** Toasts an error — except a manager-PIN dialog the user simply closed. */
export function notifyError(error: unknown) {
  if (isApprovalCancelled(error)) return
  toast.error(getErrorMessage(error))
}

export const opsMenuQuery = queryOptions({
  queryKey: opsKeys.menu(),
  queryFn: ({ signal }) => opsApi.menu(signal),
  staleTime: 60_000,
})

export const useOpsMenu = () => useQuery(opsMenuQuery)

export const useOpsSettings = () =>
  useQuery({
    queryKey: opsKeys.settings(),
    queryFn: ({ signal }) => opsApi.settings(signal),
    staleTime: 10 * 60_000,
  })

export function useActiveOrders() {
  const branchId = useOpsBranchId()
  return useQuery({
    queryKey: opsKeys.active(branchId),
    queryFn: ({ signal }) => opsApi.activeOrders(branchId, signal),
    refetchInterval: 30_000,
  })
}

export function useDeliveryOrders() {
  const branchId = useOpsBranchId()
  return useQuery({
    queryKey: opsKeys.delivery(branchId),
    queryFn: ({ signal }) => opsApi.deliveryOrders(branchId, signal),
    refetchInterval: 30_000,
  })
}

/** One order; while it has actions waiting in the offline outbox, the optimistic copy. */
export const orderQuery = (orderId: string) =>
  queryOptions({
    queryKey: opsKeys.order(orderId),
    queryFn: ({ signal }) => {
      const preview = pendingPreview(orderId)
      if (preview) return Promise.resolve(preview)
      return opsApi.order(orderId, signal)
    },
    staleTime: 5_000,
  })

export function useOrder(orderId: string | null | undefined) {
  return useQuery({ ...orderQuery(orderId ?? ''), enabled: Boolean(orderId) })
}

export function useFloor() {
  const branchId = useOpsBranchId()
  return useQuery({
    queryKey: opsKeys.floor(branchId),
    queryFn: ({ signal }) => opsApi.floor(branchId, signal),
    refetchInterval: 30_000,
  })
}

export function useWaiterInbox() {
  const branchId = useOpsBranchId()
  return useQuery({
    queryKey: opsKeys.inbox(branchId),
    queryFn: ({ signal }) => opsApi.inbox(branchId, signal),
    refetchInterval: 30_000,
  })
}

export function useKdsBoard(station: KdsStation, view: KdsView) {
  const branchId = useOpsBranchId()
  return useQuery({
    queryKey: opsKeys.kds(branchId, station, view),
    queryFn: ({ signal }) => opsApi.kds(branchId, station, view, signal),
    refetchInterval: 15_000,
    placeholderData: keepPreviousData,
  })
}

export function useDrivers() {
  const branchId = useOpsBranchId()
  return useQuery({
    queryKey: opsKeys.drivers(branchId),
    queryFn: ({ signal }) => opsApi.drivers(branchId, signal),
    staleTime: 30_000,
  })
}

export function useStaffOptions() {
  return useQuery({
    queryKey: opsKeys.staff(),
    queryFn: ({ signal }) => opsApi.staff(signal),
    staleTime: 5 * 60_000,
  })
}

export function useOrdersList(query: ListQuery) {
  return useQuery({
    queryKey: opsKeys.list(query),
    queryFn: ({ signal }) => opsApi.orders(query, signal),
    placeholderData: keepPreviousData,
  })
}

/**
 * A mutation that returns the updated order: the order cache is replaced with the server's
 * copy and every live screen refreshes.
 */
export function useOrderMutation<V>(mutationFn: (variables: V) => Promise<OrderListRow>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (order) => {
      qc.setQueryData(opsKeys.order(order.id), order)
      void qc.invalidateQueries({
        queryKey: opsKeys.live(),
        predicate: (q) => !(q.queryKey[2] === 'order' && q.queryKey[3] === order.id),
      })
      void qc.invalidateQueries({ queryKey: opsKeys.reports() })
    },
    onError: notifyError,
  })
}

/** Puts an optimistic copy of an order in the cache (offline actions). */
export function useSetOrderCache() {
  const qc = useQueryClient()
  return (order: OrderListRow) => {
    qc.setQueryData(opsKeys.order(order.id), order)
    const branchId = order.branchId
    qc.setQueryData<OrderListRow[]>(opsKeys.active(branchId), (list) => {
      if (!list) return list
      const rest = list.filter((o) => o.id !== order.id)
      return [order, ...rest]
    })
  }
}

export { offlineQueue }
