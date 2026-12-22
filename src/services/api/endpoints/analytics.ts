import type {
  AnalyticsParams,
  DailySales,
  ForecastResponse,
  HourlyResponse,
  ItemsResponse,
  KpiResponse,
  MixResponse,
  PrepTimeResponse,
  TrendResponse,
} from '@/features/dashboard/schemas/analytics.schema'
import { http } from '../client'
import { toSearchParams } from '../query-string'

const params = (p: AnalyticsParams) =>
  toSearchParams({ from: p.from, to: p.to, branchId: p.branchId, compare: p.compare })

/** Dashboard and reports aggregations; every call takes a date range, a branch and a comparison. */
export const analyticsApi = {
  kpis: (p: AnalyticsParams, signal?: AbortSignal) =>
    http.get<KpiResponse>('/analytics/kpis', { params: params(p), signal }),
  trend: (p: AnalyticsParams, signal?: AbortSignal) =>
    http.get<TrendResponse>('/analytics/trend', { params: params(p), signal }),
  hourly: (p: AnalyticsParams, signal?: AbortSignal) =>
    http.get<HourlyResponse>('/analytics/hourly', { params: params(p), signal }),
  mix: (p: AnalyticsParams, signal?: AbortSignal) =>
    http.get<MixResponse>('/analytics/mix', { params: params(p), signal }),
  items: (p: AnalyticsParams, signal?: AbortSignal) =>
    http.get<ItemsResponse>('/analytics/items', { params: params(p), signal }),
  prepTime: (p: AnalyticsParams, signal?: AbortSignal) =>
    http.get<PrepTimeResponse>('/analytics/prep-time', { params: params(p), signal }),
  daily: (p: AnalyticsParams, signal?: AbortSignal) =>
    http.get<DailySales[]>('/analytics/daily', { params: params(p), signal }),
  forecast: (branchId: string | null, days = 7, signal?: AbortSignal) =>
    http.get<ForecastResponse>('/analytics/forecast', {
      params: toSearchParams({ branchId, days }),
      signal,
    }),
}
