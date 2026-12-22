import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ordersApi } from '@/services/api'
import {
  type CustomerOrder,
  isTerminalStatus,
  type PlaceOrderRequest,
  type RatingPayload,
} from '../schemas/order.schema'

/** How often the tracker asks for a new status while the order is in progress. */
export const TRACKING_INTERVAL = 5_000

export const orderKeys = {
  detail: (id: string) => ['shop', 'order', id] as const,
}

export function useOrder(id: string) {
  return useQuery({
    queryKey: orderKeys.detail(id),
    queryFn: ({ signal }) => ordersApi.get(id, signal),
    refetchInterval: (query) => {
      const order = query.state.data
      return order && isTerminalStatus(order.status) ? false : TRACKING_INTERVAL
    },
    refetchIntervalInBackground: false,
    staleTime: 0,
  })
}

export function usePlaceOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: PlaceOrderRequest) => ordersApi.place(payload),
    onSuccess: (order) => {
      qc.setQueryData(orderKeys.detail(order.id), order)
      void qc.invalidateQueries({ queryKey: ['customer'] })
      if (order.table) void qc.invalidateQueries({ queryKey: ['shop', 'table', order.table.token] })
    },
  })
}

export function useRateOrder(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: RatingPayload) => ordersApi.rate(id, payload),
    onSuccess: (order: CustomerOrder) => {
      qc.setQueryData(orderKeys.detail(id), order)
      void qc.invalidateQueries({ queryKey: ['customer', 'orders'] })
    },
  })
}
