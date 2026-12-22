/**
 * Aggregation hooks for the dashboard and the reports center. Each takes a date range, a branch
 * (null = all the user can see) and a comparison (previous period, last year or none).
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { analyticsApi } from '@/services/api'
import type { AnalyticsParams } from '../schemas/analytics.schema'

export const analyticsKeys = {
  all: ['analytics'] as const,
  of: (kind: string, p: AnalyticsParams | object) => [...analyticsKeys.all, kind, p] as const,
}

const STALE = 60_000

const normalize = (p: AnalyticsParams): AnalyticsParams => ({
  from: p.from,
  to: p.to,
  branchId: p.branchId ?? null,
  compare: p.compare ?? 'previous',
})

export function useKpis(params: AnalyticsParams) {
  const p = normalize(params)
  return useQuery({
    queryKey: analyticsKeys.of('kpis', p),
    queryFn: ({ signal }) => analyticsApi.kpis(p, signal),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  })
}

export function useSalesTrend(params: AnalyticsParams) {
  const p = normalize(params)
  return useQuery({
    queryKey: analyticsKeys.of('trend', p),
    queryFn: ({ signal }) => analyticsApi.trend(p, signal),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  })
}

export function useHourlySales(params: AnalyticsParams) {
  const p = normalize(params)
  return useQuery({
    queryKey: analyticsKeys.of('hourly', p),
    queryFn: ({ signal }) => analyticsApi.hourly(p, signal),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  })
}

export function useSalesMix(params: AnalyticsParams) {
  const p = normalize(params)
  return useQuery({
    queryKey: analyticsKeys.of('mix', p),
    queryFn: ({ signal }) => analyticsApi.mix(p, signal),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  })
}

/** Top / bottom items and menu engineering (popularity × margin). */
export function useItemPerformance(params: AnalyticsParams) {
  const p = normalize(params)
  return useQuery({
    queryKey: analyticsKeys.of('items', p),
    queryFn: ({ signal }) => analyticsApi.items(p, signal),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  })
}

export function usePrepTime(params: AnalyticsParams) {
  const p = normalize(params)
  return useQuery({
    queryKey: analyticsKeys.of('prep', p),
    queryFn: ({ signal }) => analyticsApi.prepTime(p, signal),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  })
}

/** Net sales, orders and guests per branch and day (branch comparisons, exports). */
export function useDailySales(params: AnalyticsParams) {
  const p = normalize(params)
  return useQuery({
    queryKey: analyticsKeys.of('daily', p),
    queryFn: ({ signal }) => analyticsApi.daily(p, signal),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  })
}

/** Expected sales for the coming days (same weekday, last four weeks) — for staffing. */
export function useSalesForecast(branchId: string | null, days = 7) {
  return useQuery({
    queryKey: analyticsKeys.of('forecast', { branchId, days }),
    queryFn: ({ signal }) => analyticsApi.forecast(branchId, days, signal),
    staleTime: 5 * STALE,
  })
}
