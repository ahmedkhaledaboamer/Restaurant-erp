import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { notifyError } from '@/features/orders/api/use-ops'
import { opsKeys } from '@/features/orders/api/ops-keys'
import { useOpsBranchId } from '@/features/orders/api/use-ops-branch'
import { withApproval } from '@/features/orders/lib/approval'
import { opsApi } from '@/services/api'
import type { CashCount, CashMovementRequest } from '../schemas/shift.schema'

export function useCurrentShift({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: opsKeys.currentShift(),
    queryFn: ({ signal }) => opsApi.currentShift(signal),
    enabled,
    refetchInterval: 60_000,
  })
}

export function useShifts() {
  const branchId = useOpsBranchId()
  return useQuery({
    queryKey: opsKeys.shifts(branchId),
    queryFn: ({ signal }) => opsApi.shifts(branchId, signal),
  })
}

export function useShiftReport(shiftId: string | null | undefined) {
  return useQuery({
    queryKey: opsKeys.report(shiftId ?? ''),
    queryFn: ({ signal }) => opsApi.shiftReport(shiftId!, signal),
    enabled: Boolean(shiftId),
  })
}

function useRefreshShifts() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: opsKeys.currentShift() })
    void qc.invalidateQueries({ queryKey: opsKeys.reports() })
  }
}

export function useOpenShift() {
  const branchId = useOpsBranchId()
  const refresh = useRefreshShifts()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { pin: string; openingCount: CashCount }) =>
      opsApi.openShift({ ...v, branchId }),
    onSuccess: (shift) => {
      qc.setQueryData(opsKeys.currentShift(), shift)
      refresh()
    },
  })
}

export function useCashMovement(shiftId: string) {
  const refresh = useRefreshShifts()
  return useMutation({
    mutationFn: (v: Omit<CashMovementRequest, 'approvalId'>) =>
      withApproval('cashOut', (approvalId) => opsApi.cashMovement(shiftId, { ...v, approvalId })),
    onSuccess: refresh,
    onError: notifyError,
  })
}

export function useCloseShift(shiftId: string) {
  const refresh = useRefreshShifts()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { closingCount: CashCount; note: string }) =>
      withApproval('closeShift', (approvalId) => opsApi.closeShift(shiftId, { ...v, approvalId })),
    onSuccess: (report) => {
      qc.setQueryData(opsKeys.currentShift(), null)
      qc.setQueryData(opsKeys.report(shiftId), report)
      refresh()
    },
    onError: notifyError,
  })
}
