import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePeopleMutation } from '@/features/employees/api/mutation'
import i18n from '@/lib/i18n'
import { hrApi } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type { LeavePayload } from '../schemas/leave.schema'

export const leaveKeys = {
  all: ['leaves'] as const,
  list: (query: ListQuery) => [...leaveKeys.all, 'list', query] as const,
  balances: (employeeId: string) => [...leaveKeys.all, 'balances', employeeId] as const,
  calendar: (from: string, to: string, branchId: string | null) =>
    [...leaveKeys.all, 'calendar', from, to, branchId] as const,
}

export const useLeaves = (query: ListQuery) =>
  useQuery({
    queryKey: leaveKeys.list(query),
    queryFn: ({ signal }) => hrApi.leaves(query, signal),
    placeholderData: keepPreviousData,
  })

export const fetchAllLeaves = (query: ListQuery) =>
  hrApi.leaves({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export const useLeaveBalances = (employeeId: string | null) =>
  useQuery({
    queryKey: leaveKeys.balances(employeeId ?? ''),
    queryFn: () => hrApi.leaveBalances(employeeId!),
    enabled: Boolean(employeeId),
  })

export const useLeaveCalendar = (from: string, to: string, branchId: string | null) =>
  useQuery({
    queryKey: leaveKeys.calendar(from, to, branchId),
    queryFn: () => hrApi.leaveCalendar(from, to, branchId),
    placeholderData: keepPreviousData,
  })

const related = [leaveKeys.all, ['attendance'], ['schedule'], ['employees'], ['notifications']]

export const useRequestLeave = () =>
  usePeopleMutation({
    mutationFn: (payload: LeavePayload) => hrApi.requestLeave(payload),
    invalidate: related,
    success: 'hr.leaves.toast.requested',
  })

export const useDecideLeave = () =>
  usePeopleMutation({
    mutationFn: (v: { id: string; decision: 'approved' | 'rejected'; comment: string }) =>
      hrApi.decideLeave(v.id, v.decision, v.comment),
    invalidate: related,
    success: (l) => i18n.t(`hr.leaves.toast.${l.status}`),
    fieldErrorsInline: false,
  })

export const useCancelLeave = () =>
  usePeopleMutation({
    mutationFn: (id: string) => hrApi.cancelLeave(id),
    invalidate: related,
    success: 'hr.leaves.toast.cancelled',
    fieldErrorsInline: false,
  })
