/**
 * Per-browser report preferences: favourites, saved custom views and (mock) schedules. Kept in
 * localStorage and shared live between the library and the report screens.
 */
import { useSyncExternalStore } from 'react'
import { storage } from '@/lib/storage'

export interface ReportViewParams {
  range: string
  from?: string
  to?: string
  branchId: string | null
}

export interface SavedReportView {
  id: string
  reportId: string
  name: string
  params: ReportViewParams
  createdAt: string
}

export const SCHEDULE_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const
export const SCHEDULE_FORMATS = ['pdf', 'excel', 'csv'] as const
export const SCHEDULE_CHANNELS = ['email', 'whatsapp'] as const

export interface ReportSchedule {
  id: string
  reportId: string
  frequency: (typeof SCHEDULE_FREQUENCIES)[number]
  /** 0 = Monday (weekly) or day of month 1–28 (monthly) */
  day: number
  time: string
  format: (typeof SCHEDULE_FORMATS)[number]
  channel: (typeof SCHEDULE_CHANNELS)[number]
  recipients: string[]
  params: ReportViewParams
  createdAt: string
}

interface ReportPrefs {
  favourites: string[]
  views: SavedReportView[]
  schedules: ReportSchedule[]
}

const KEY = 'reports.prefs.v1'
const EMPTY: ReportPrefs = { favourites: [], views: [], schedules: [] }

let state: ReportPrefs = { ...EMPTY, ...storage.get<Partial<ReportPrefs>>(KEY, {}) }
const listeners = new Set<() => void>()

function update(next: (s: ReportPrefs) => ReportPrefs) {
  state = next(state)
  storage.set(KEY, state)
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

const newId = () => Math.random().toString(36).slice(2, 10)

export function useReportPrefs() {
  return useSyncExternalStore(subscribe, () => state)
}

export const reportPrefs = {
  toggleFavourite: (reportId: string) =>
    update((s) => ({
      ...s,
      favourites: s.favourites.includes(reportId)
        ? s.favourites.filter((id) => id !== reportId)
        : [...s.favourites, reportId],
    })),
  saveView: (view: Omit<SavedReportView, 'id' | 'createdAt'>) => {
    const created = { ...view, id: newId(), createdAt: new Date().toISOString() }
    update((s) => ({ ...s, views: [...s.views, created] }))
    return created
  },
  removeView: (id: string) => update((s) => ({ ...s, views: s.views.filter((v) => v.id !== id) })),
  saveSchedule: (schedule: Omit<ReportSchedule, 'id' | 'createdAt'>) => {
    const created = { ...schedule, id: newId(), createdAt: new Date().toISOString() }
    update((s) => ({ ...s, schedules: [...s.schedules, created] }))
    return created
  },
  removeSchedule: (id: string) =>
    update((s) => ({ ...s, schedules: s.schedules.filter((x) => x.id !== id) })),
}
