import { useMutation, useQueryClient } from '@tanstack/react-query'
import { opsKeys } from '@/features/orders/api/ops-keys'
import { notifyError } from '@/features/orders/api/use-ops'
import { useOpsBranchId } from '@/features/orders/api/use-ops-branch'
import type { KitchenStatus } from '@/features/orders/schemas/order.schema'
import { opsApi } from '@/services/api'
import type { KdsBoard, KdsStation, KdsTicket, KdsView } from '../schemas/kds.schema'

/**
 * Kitchen actions with optimistic updates: the screen changes on tap, the server catches up,
 * and a failure puts the board back as it was.
 */
export function useKdsActions(station: KdsStation, view: KdsView) {
  const qc = useQueryClient()
  const branchId = useOpsBranchId()
  const key = opsKeys.kds(branchId, station, view)

  const optimistic = async (fn: (tickets: KdsTicket[]) => KdsTicket[]) => {
    await qc.cancelQueries({ queryKey: key })
    const previous = qc.getQueryData<KdsBoard>(key)
    if (previous) qc.setQueryData<KdsBoard>(key, { ...previous, tickets: fn(previous.tickets) })
    return { previous }
  }
  const rollback = (error: unknown, _v: unknown, ctx?: { previous?: KdsBoard }) => {
    if (ctx?.previous) qc.setQueryData(key, ctx.previous)
    notifyError(error)
  }
  const settle = () => void qc.invalidateQueries({ queryKey: opsKeys.live() })

  return {
    itemStatus: useMutation({
      mutationFn: (v: { orderId: string; itemId: string; status: KitchenStatus }) =>
        opsApi.itemStatus(v.orderId, v.itemId, v.status),
      onMutate: (v) =>
        optimistic((tickets) =>
          tickets.map((tk) =>
            tk.orderId !== v.orderId
              ? tk
              : {
                  ...tk,
                  items: tk.items.map((i) => (i.id === v.itemId ? { ...i, status: v.status } : i)),
                },
          ),
        ),
      onError: rollback,
      onSettled: settle,
    }),
    bump: useMutation({
      mutationFn: (ticket: KdsTicket) => opsApi.bump(ticket.id, station),
      onMutate: (ticket) => optimistic((tickets) => tickets.filter((tk) => tk.id !== ticket.id)),
      onError: rollback,
      onSettled: settle,
    }),
    recall: useMutation({
      mutationFn: (ticketId: string) => opsApi.recall(ticketId, station),
      onMutate: (ticketId) =>
        optimistic((tickets) =>
          view === 'recall' ? tickets.filter((tk) => tk.id !== ticketId) : tickets,
        ),
      onError: rollback,
      onSettled: settle,
    }),
    serve: useMutation({
      mutationFn: (ticket: KdsTicket) => opsApi.serveTicket(ticket.id),
      onMutate: (ticket) => optimistic((tickets) => tickets.filter((tk) => tk.id !== ticket.id)),
      onError: rollback,
      onSettled: settle,
    }),
  }
}
