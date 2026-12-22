import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePeopleMutation } from '@/features/employees/api/mutation'
import i18n from '@/lib/i18n'
import { crmApi } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type { CustomerPayload, Segment } from '../schemas/crm.schema'

export const customerKeys = {
  all: ['crm'] as const,
  list: (query: ListQuery) => [...customerKeys.all, 'list', query] as const,
  stats: () => [...customerKeys.all, 'stats'] as const,
  detail: (id: string) => [...customerKeys.all, 'detail', id] as const,
  segments: () => [...customerKeys.all, 'segments'] as const,
}

export const useCrmCustomers = (query: ListQuery, enabled = true) =>
  useQuery({
    queryKey: customerKeys.list(query),
    queryFn: ({ signal }) => crmApi.customers(query, signal),
    placeholderData: keepPreviousData,
    enabled,
  })

export const fetchAllCustomers = (query: ListQuery) =>
  crmApi.customers({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

/** Customer KPIs (totals, new this month, VIP, at risk, points liability) for dashboards. */
export const useCustomerStats = (enabled = true) =>
  useQuery({ queryKey: customerKeys.stats(), queryFn: crmApi.stats, enabled })

export const useCustomerProfile = (id: string) =>
  useQuery({ queryKey: customerKeys.detail(id), queryFn: () => crmApi.customer(id) })

export const useSegments = () =>
  useQuery({ queryKey: customerKeys.segments(), queryFn: crmApi.segments })

export const useCreateCustomer = () =>
  usePeopleMutation({
    mutationFn: (payload: CustomerPayload) => crmApi.createCustomer(payload),
    invalidate: [customerKeys.all],
    success: (c) => i18n.t('crm.customers.toast.created', { name: c.name }),
  })

export const useUpdateCustomer = () =>
  usePeopleMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CustomerPayload }) =>
      crmApi.updateCustomer(id, payload),
    invalidate: [customerKeys.all],
    success: (c) => i18n.t('crm.customers.toast.updated', { name: c.name }),
  })

export const useDeleteCustomer = () =>
  usePeopleMutation({
    mutationFn: ({ id }: { id: string; name: string }) => crmApi.deleteCustomer(id),
    invalidate: [customerKeys.all],
    success: (_d, v) => i18n.t('crm.customers.toast.deleted', { name: v.name }),
    fieldErrorsInline: false,
  })

export const useAdjustPoints = () =>
  usePeopleMutation({
    mutationFn: (v: { id: string; points: number; reason: string }) =>
      crmApi.adjustPoints(v.id, v.points, v.reason),
    invalidate: [customerKeys.all, ['loyalty']],
    success: 'crm.customers.toast.pointsAdjusted',
  })

export const useCreateSegment = () =>
  usePeopleMutation({
    mutationFn: (payload: Pick<Segment, 'nameEn' | 'nameAr' | 'filters'>) =>
      crmApi.createSegment(payload),
    invalidate: [customerKeys.segments()],
    success: 'crm.segments.toast.created',
  })

export const useDeleteSegment = () =>
  usePeopleMutation({
    mutationFn: (id: string) => crmApi.deleteSegment(id),
    invalidate: [customerKeys.segments()],
    success: 'crm.segments.toast.deleted',
    fieldErrorsInline: false,
  })
