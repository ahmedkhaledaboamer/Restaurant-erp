import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { usePeopleMutation } from '@/features/employees/api/mutation'
import { hrApi, type RangeQuery } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type { ScheduleShift } from '@/features/scheduling/schemas/schedule.schema'
import type { AttendanceEditPayload } from '../schemas/attendance.schema'

export const attendanceKeys = {
  all: ['attendance'] as const,
  list: (query: ListQuery) => [...attendanceKeys.all, 'list', query] as const,
  summary: (q: RangeQuery) => [...attendanceKeys.all, 'summary', q] as const,
  calendar: (employeeId: string, month: string) =>
    [...attendanceKeys.all, 'calendar', employeeId, month] as const,
  checkIn: () => [...attendanceKeys.all, 'me'] as const,
}

export const scheduleKeys = {
  all: ['schedule'] as const,
  week: (week: string, branchId: string | null) => [...scheduleKeys.all, week, branchId] as const,
}

export const useAttendance = (query: ListQuery) =>
  useQuery({
    queryKey: attendanceKeys.list(query),
    queryFn: ({ signal }) => hrApi.attendance(query, signal),
    placeholderData: keepPreviousData,
  })

export const fetchAllAttendance = (query: ListQuery) =>
  hrApi.attendance({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

/** Per-employee attendance totals for a range — for dashboards, reports and payroll previews. */
export const useAttendanceSummary = (q: RangeQuery, enabled = true) =>
  useQuery({
    queryKey: attendanceKeys.summary(q),
    queryFn: () => hrApi.attendanceSummary(q),
    enabled,
  })

export const useAttendanceCalendar = (employeeId: string | null, month: string) =>
  useQuery({
    queryKey: attendanceKeys.calendar(employeeId ?? '', month),
    queryFn: () => hrApi.attendanceCalendar(employeeId!, month),
    enabled: Boolean(employeeId),
    placeholderData: keepPreviousData,
  })

export const useEditAttendance = () =>
  usePeopleMutation({
    mutationFn: ({ id, payload }: { id: string; payload: AttendanceEditPayload }) =>
      hrApi.editAttendance(id, payload),
    invalidate: [attendanceKeys.all, ['payroll']],
    success: 'hr.attendance.toast.updated',
  })

/** PIN-screen clock in/out (no session needed). */
export const useClock = () =>
  useMutation({
    mutationFn: ({ userId, pin }: { userId: string; pin: string }) => hrApi.clock(userId, pin),
  })

export const useCheckInStatus = () =>
  useQuery({ queryKey: attendanceKeys.checkIn(), queryFn: hrApi.checkInStatus })

export function useCheckIn() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: hrApi.checkIn,
    onSettled: () => void qc.invalidateQueries({ queryKey: attendanceKeys.all }),
  })
}

/* ─── Schedule ─────────────────────────────────────────────────────────── */

export const useScheduleWeek = (week: string, branchId: string | null) =>
  useQuery({
    queryKey: scheduleKeys.week(week, branchId),
    queryFn: () => hrApi.schedule(week, branchId),
    placeholderData: keepPreviousData,
  })

export const useSaveSchedule = () =>
  usePeopleMutation({
    mutationFn: (v: { weekStart: string; branchId: string | null; shifts: ScheduleShift[] }) =>
      hrApi.saveSchedule(v.weekStart, v.branchId, v.shifts),
    invalidate: [scheduleKeys.all, attendanceKeys.all, ['payroll']],
    success: 'hr.schedule.toast.saved',
  })

export const useCopyPreviousWeek = () =>
  usePeopleMutation({
    mutationFn: (v: { weekStart: string; branchId: string | null }) =>
      hrApi.copyPreviousWeek(v.weekStart, v.branchId),
    invalidate: [scheduleKeys.all],
    success: 'hr.schedule.toast.copied',
  })
