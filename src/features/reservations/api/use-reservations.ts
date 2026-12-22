import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePeopleMutation } from '@/features/employees/api/mutation'
import i18n from '@/lib/i18n'
import { reservationsApi } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type {
  MessageChannel,
  MessageTemplate,
  ReservationPayload,
  ReservationStatus,
  WaitlistEntry,
  WaitlistPayload,
} from '../schemas/reservation.schema'

export const reservationKeys = {
  all: ['reservations'] as const,
  list: (query: ListQuery) => [...reservationKeys.all, 'list', query] as const,
  timeline: (date: string, branchId: string | null) =>
    [...reservationKeys.all, 'timeline', date, branchId] as const,
  availability: (q: object) => [...reservationKeys.all, 'availability', q] as const,
  waitlist: (branchId: string | null) => [...reservationKeys.all, 'waitlist', branchId] as const,
}

// The floor plan shows "reserved" tables too
const related = [reservationKeys.all, ['ops'], ['tables'], ['floor'], ['notifications']]

export const useReservations = (query: ListQuery, enabled = true) =>
  useQuery({
    queryKey: reservationKeys.list(query),
    queryFn: ({ signal }) => reservationsApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled,
  })

export const fetchAllReservations = (query: ListQuery) =>
  reservationsApi.list({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export const useReservationTimeline = (date: string, branchId: string | null) =>
  useQuery({
    queryKey: reservationKeys.timeline(date, branchId),
    queryFn: () => reservationsApi.timeline(date, branchId),
    placeholderData: keepPreviousData,
  })

export const useTableSuggestions = (
  q: {
    branchId: string
    date: string
    time: string
    duration: number
    partySize: number
    exceptId?: string
  },
  enabled: boolean,
) =>
  useQuery({
    queryKey: reservationKeys.availability(q),
    queryFn: () => reservationsApi.availability(q),
    enabled,
    placeholderData: keepPreviousData,
  })

export const useWaitlist = (branchId: string | null) =>
  useQuery({
    queryKey: reservationKeys.waitlist(branchId),
    queryFn: () => reservationsApi.waitlist(branchId),
    refetchInterval: 30_000,
  })

export const useCreateReservation = () =>
  usePeopleMutation({
    mutationFn: (payload: ReservationPayload) => reservationsApi.create(payload),
    invalidate: related,
    success: (r) => i18n.t('crm.reservations.toast.created', { code: r.code }),
  })

export const useUpdateReservation = () =>
  usePeopleMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<ReservationPayload> }) =>
      reservationsApi.update(id, payload),
    invalidate: related,
    success: (r) => i18n.t('crm.reservations.toast.updated', { code: r.code }),
    fieldErrorsInline: false,
  })

export const useReservationStatus = () =>
  usePeopleMutation({
    mutationFn: ({ id, status }: { id: string; status: ReservationStatus }) =>
      reservationsApi.setStatus(id, status),
    invalidate: related,
    success: (r) =>
      i18n.t('crm.reservations.toast.status', {
        code: r.code,
        status: i18n.t(`crm.reservations.status.${r.status}`),
      }),
  })

export const useSendReservationMessage = () =>
  usePeopleMutation({
    mutationFn: (v: { id: string; channel: MessageChannel; template: MessageTemplate }) =>
      reservationsApi.message(v.id, v.channel, v.template),
    invalidate: [reservationKeys.all],
    success: 'crm.reservations.toast.messageSent',
  })

export const useDeleteReservation = () =>
  usePeopleMutation({
    mutationFn: (id: string) => reservationsApi.remove(id),
    invalidate: related,
    success: 'crm.reservations.toast.deleted',
  })

export const useAddToWaitlist = () =>
  usePeopleMutation({
    mutationFn: (payload: WaitlistPayload & { branchId: string }) =>
      reservationsApi.addToWaitlist(payload),
    invalidate: [reservationKeys.all],
    success: 'crm.waitlist.toast.added',
  })

export const useWaitlistStatus = () =>
  usePeopleMutation({
    mutationFn: ({ id, status }: { id: string; status: WaitlistEntry['status'] }) =>
      reservationsApi.setWaitlistStatus(id, status),
    invalidate: [reservationKeys.all],
  })
