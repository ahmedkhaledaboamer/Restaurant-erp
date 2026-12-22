import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePeopleMutation } from '@/features/employees/api/mutation'
import i18n from '@/lib/i18n'
import { hrApi, type RangeQuery } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type { AdvancePayload, HrRules, PaidFrom, PayrollLinePatch } from '../schemas/payroll.schema'

export const payrollKeys = {
  all: ['payroll'] as const,
  runs: (query: ListQuery) => [...payrollKeys.all, 'runs', query] as const,
  run: (id: string) => [...payrollKeys.all, 'run', id] as const,
  advances: () => [...payrollKeys.all, 'advances'] as const,
  performance: (q: RangeQuery) => [...payrollKeys.all, 'performance', q] as const,
  labour: (q: RangeQuery) => [...payrollKeys.all, 'labour', q] as const,
  rules: () => ['hr-rules'] as const,
}

export const usePayrollRuns = (query: ListQuery) =>
  useQuery({
    queryKey: payrollKeys.runs(query),
    queryFn: ({ signal }) => hrApi.payrollRuns(query, signal),
    placeholderData: keepPreviousData,
  })

export const usePayrollRun = (id: string) =>
  useQuery({ queryKey: payrollKeys.run(id), queryFn: () => hrApi.payrollRun(id) })

export const useAdvances = () =>
  useQuery({ queryKey: payrollKeys.advances(), queryFn: hrApi.advances })

export const useStaffPerformance = (q: RangeQuery) =>
  useQuery({
    queryKey: payrollKeys.performance(q),
    queryFn: () => hrApi.performance(q),
    placeholderData: keepPreviousData,
  })

/** Labour cost for a period/branch: scheduled cost, forecast sales, labour %, paid payroll. */
export const useLabourSummary = (q: RangeQuery, enabled = true) =>
  useQuery({ queryKey: payrollKeys.labour(q), queryFn: () => hrApi.labour(q), enabled })

export const useHrRules = () =>
  useQuery({ queryKey: payrollKeys.rules(), queryFn: hrApi.rules, staleTime: 60_000 })

export const useCreatePayrollRun = () =>
  usePeopleMutation({
    mutationFn: ({ period, branchId }: { period: string; branchId: string | null }) =>
      hrApi.createPayrollRun(period, branchId),
    invalidate: [payrollKeys.all],
    success: (run) => i18n.t('hr.payroll.toast.created', { number: run.number }),
  })

export const useRecalculateRun = () =>
  usePeopleMutation({
    mutationFn: (id: string) => hrApi.recalculateRun(id),
    invalidate: [payrollKeys.all],
    success: 'hr.payroll.toast.recalculated',
  })

export const usePatchPayrollLine = () =>
  usePeopleMutation({
    mutationFn: (v: { id: string; employeeId: string; patch: PayrollLinePatch }) =>
      hrApi.patchPayrollLine(v.id, v.employeeId, v.patch),
    invalidate: [payrollKeys.all],
    success: 'hr.payroll.toast.lineUpdated',
  })

export const useApproveRun = () =>
  usePeopleMutation({
    mutationFn: (id: string) => hrApi.approveRun(id),
    invalidate: [payrollKeys.all],
    success: 'hr.payroll.toast.approved',
    fieldErrorsInline: false,
  })

export const usePayRun = () =>
  usePeopleMutation({
    mutationFn: ({ id, paidFrom }: { id: string; paidFrom: PaidFrom }) =>
      hrApi.payRun(id, paidFrom),
    invalidate: [payrollKeys.all, ['employees']],
    success: 'hr.payroll.toast.paid',
    fieldErrorsInline: false,
  })

export const useDeleteRun = () =>
  usePeopleMutation({
    mutationFn: (id: string) => hrApi.deleteRun(id),
    invalidate: [payrollKeys.all],
    success: 'hr.payroll.toast.deleted',
    fieldErrorsInline: false,
  })

export const useCreateAdvance = () =>
  usePeopleMutation({
    mutationFn: (payload: AdvancePayload) => hrApi.createAdvance(payload),
    invalidate: [payrollKeys.all, ['employees']],
    success: 'hr.advances.toast.created',
  })

export const useDeleteAdvance = () =>
  usePeopleMutation({
    mutationFn: (id: string) => hrApi.deleteAdvance(id),
    invalidate: [payrollKeys.all, ['employees']],
    success: 'hr.advances.toast.deleted',
    fieldErrorsInline: false,
  })

export const useSaveHrRules = () =>
  usePeopleMutation({
    mutationFn: (rules: HrRules) => hrApi.saveRules(rules),
    invalidate: [payrollKeys.rules(), payrollKeys.all, ['schedule']],
    success: 'hr.rules.toast.saved',
  })
