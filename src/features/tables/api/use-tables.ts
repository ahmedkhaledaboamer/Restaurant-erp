import { useMutation, useQueryClient } from '@tanstack/react-query'
import { opsKeys } from '@/features/orders/api/ops-keys'
import { notifyError } from '@/features/orders/api/use-ops'
import { useOpsBranchId } from '@/features/orders/api/use-ops-branch'
import { opsApi } from '@/services/api'
import type { FloorLayout, FloorView } from '../schemas/table.schema'

/** Floor actions: each returns the fresh floor, which replaces the cached one. */
export function useFloorAction<V>(fn: (v: V) => Promise<FloorView>) {
  const qc = useQueryClient()
  const branchId = useOpsBranchId()
  return useMutation({
    mutationFn: fn,
    onSuccess: (floor) => {
      qc.setQueryData(opsKeys.floor(branchId), floor)
      void qc.invalidateQueries({
        queryKey: opsKeys.live(),
        predicate: (q) => q.queryKey[2] !== 'floor',
      })
    },
    onError: notifyError,
  })
}

export function useTableActions() {
  return {
    clean: useFloorAction((tableId: string) => opsApi.cleanTable(tableId)),
    requestBill: useFloorAction((tableId: string) => opsApi.requestBill(tableId)),
    move: useFloorAction((v: { orderId: string; toTableId: string }) =>
      opsApi.moveOrder(v.orderId, { toTableId: v.toTableId }),
    ),
    merge: useFloorAction((v: { tableId: string; tableIds: string[] }) =>
      opsApi.mergeTables(v.tableId, { tableIds: v.tableIds }),
    ),
    split: useFloorAction(
      (v: {
        tableId: string
        orderId: string
        toTableId: string
        items: { itemId: string; quantity: number }[]
      }) =>
        opsApi.splitTable(v.tableId, {
          orderId: v.orderId,
          toTableId: v.toTableId,
          items: v.items,
        }),
    ),
    save: useFloorAction((layout: FloorLayout) => opsApi.saveFloor(layout)),
  }
}

/** Waiter inbox actions (acknowledge a call, mark ready food served). */
export function useInboxActions() {
  const qc = useQueryClient()
  const branchId = useOpsBranchId()
  const onSuccess = () => void qc.invalidateQueries({ queryKey: opsKeys.live() })
  return {
    done: useMutation({
      mutationFn: (callId: string) => opsApi.doneCall(callId),
      onSuccess: (inbox) => {
        qc.setQueryData(opsKeys.inbox(branchId), inbox)
        onSuccess()
      },
      onError: notifyError,
    }),
    served: useMutation({
      mutationFn: (v: { orderId: string; round: number }) => opsApi.servedReady(v.orderId, v.round),
      onSuccess: (inbox) => {
        qc.setQueryData(opsKeys.inbox(branchId), inbox)
        onSuccess()
      },
      onError: notifyError,
    }),
  }
}
