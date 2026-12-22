import { http, HttpResponse } from 'msw'
import {
  dailySales,
  forecast,
  hourlySales,
  itemPerformance,
  kpis,
  prepTime,
  salesMix,
  trend,
  type AnalyticsQuery,
} from '../finance/analytics'
import { branchScope, compareMode, dateRange } from '../finance/scope'
import { db } from '../db'
import { requirePermission, simulate } from '../utils'

const api = (path: string) => `*/api${path}`

function query(request: Request): AnalyticsQuery {
  const user = requirePermission(request, ['dashboard.view', 'reports.view'])
  const url = new URL(request.url)
  return {
    ...dateRange(url),
    branchIds: branchScope(user, url.searchParams.get('branchId')),
    compare: compareMode(url),
  }
}

/** Dashboard and reports aggregations (GET, query: from, to, branchId, compare). */
export const analyticsHandlers = [
  http.get(api('/analytics/kpis'), async ({ request }) => {
    await simulate()
    return HttpResponse.json(kpis(db, query(request)))
  }),
  http.get(api('/analytics/trend'), async ({ request }) => {
    await simulate()
    return HttpResponse.json(trend(db, query(request)))
  }),
  http.get(api('/analytics/hourly'), async ({ request }) => {
    await simulate()
    return HttpResponse.json(hourlySales(db, query(request)))
  }),
  http.get(api('/analytics/mix'), async ({ request }) => {
    await simulate()
    return HttpResponse.json(salesMix(db, query(request)))
  }),
  http.get(api('/analytics/items'), async ({ request }) => {
    await simulate()
    return HttpResponse.json(itemPerformance(db, query(request)))
  }),
  http.get(api('/analytics/prep-time'), async ({ request }) => {
    await simulate()
    return HttpResponse.json(prepTime(db, query(request)))
  }),
  http.get(api('/analytics/daily'), async ({ request }) => {
    await simulate()
    return HttpResponse.json(dailySales(db, query(request)))
  }),
  http.get(api('/analytics/forecast'), async ({ request }) => {
    await simulate()
    const q = query(request)
    const days = Math.min(
      Math.max(Number(new URL(request.url).searchParams.get('days')) || 7, 1),
      28,
    )
    return HttpResponse.json(forecast(db, q.branchIds, days))
  }),
]
