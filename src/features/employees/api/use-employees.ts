import { keepPreviousData, useQuery } from '@tanstack/react-query'
import i18n from '@/lib/i18n'
import { hrApi } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type { DocumentPayload, EmployeePayload } from '../schemas/employee.schema'
import { usePeopleMutation } from './mutation'

export const employeeKeys = {
  all: ['employees'] as const,
  list: (query: ListQuery) => [...employeeKeys.all, 'list', query] as const,
  options: () => [...employeeKeys.all, 'options'] as const,
  detail: (id: string) => [...employeeKeys.all, 'detail', id] as const,
  overview: (id: string) => [...employeeKeys.all, 'overview', id] as const,
  expiring: (within: number) => [...employeeKeys.all, 'expiring', within] as const,
}

export const useEmployees = (query: ListQuery) =>
  useQuery({
    queryKey: employeeKeys.list(query),
    queryFn: ({ signal }) => hrApi.employees(query, signal),
    placeholderData: keepPreviousData,
  })

export const fetchAllEmployees = (query: ListQuery) =>
  hrApi.employees({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export const useEmployeeOptions = (enabled = true) =>
  useQuery({
    queryKey: employeeKeys.options(),
    queryFn: hrApi.employeeOptions,
    staleTime: 60_000,
    enabled,
  })

export const useEmployee = (id: string) =>
  useQuery({ queryKey: employeeKeys.detail(id), queryFn: () => hrApi.employee(id) })

export const useEmployeeOverview = (id: string) =>
  useQuery({ queryKey: employeeKeys.overview(id), queryFn: () => hrApi.employeeOverview(id) })

/** Documents expiring within N days (visa, Emirates ID, health card). */
export const useExpiringDocuments = (within = 30, enabled = true) =>
  useQuery({
    queryKey: employeeKeys.expiring(within),
    queryFn: () => hrApi.expiringDocuments(within),
    enabled,
  })

export const useCreateEmployee = () =>
  usePeopleMutation({
    mutationFn: (payload: EmployeePayload) => hrApi.createEmployee(payload),
    invalidate: [employeeKeys.all],
    success: (e) => i18n.t('hr.employees.toast.created', { name: e.name }),
  })

export const useUpdateEmployee = () =>
  usePeopleMutation({
    mutationFn: ({ id, payload }: { id: string; payload: EmployeePayload }) =>
      hrApi.updateEmployee(id, payload),
    invalidate: [employeeKeys.all],
    success: (e) => i18n.t('hr.employees.toast.updated', { name: e.name }),
  })

export const useDeleteEmployee = () =>
  usePeopleMutation({
    mutationFn: ({ id }: { id: string; name: string }) => hrApi.deleteEmployee(id),
    invalidate: [employeeKeys.all],
    success: (_d, v) => i18n.t('hr.employees.toast.deleted', { name: v.name }),
    fieldErrorsInline: false,
  })

export const useSaveDocument = () =>
  usePeopleMutation({
    mutationFn: ({ id, payload }: { id: string; payload: DocumentPayload }) =>
      hrApi.saveDocument(id, payload),
    invalidate: [employeeKeys.all, ['notifications']],
    success: 'hr.documents.toast.saved',
  })

export const useDeleteDocument = () =>
  usePeopleMutation({
    mutationFn: ({ id, type }: { id: string; type: string }) => hrApi.deleteDocument(id, type),
    invalidate: [employeeKeys.all],
    success: 'hr.documents.toast.deleted',
  })
