import { http, HttpResponse } from 'msw'
import type { DashboardSummary } from '@/features/dashboard/schemas/dashboard.schema'
import { syncAlertNotifications } from '../back-office/views'
import { db, persist } from '../db'
import { systemConfig } from '../system-config'
import { MENU_ITEMS } from '../seed/fixtures'
import { currentUser, fail, requirePermission, seededRandom, simulate } from '../utils'

const api = (path: string) => `*/api${path}`
const DAY = 86_400_000

const dubaiDay = (ms: number) => new Date(ms + 4 * 3_600_000).toISOString().slice(0, 10)

export const dashboardHandlers = [
  http.get(api('/dashboard/summary'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'dashboard.view')
    const branchId = new URL(request.url).searchParams.get('branchId')
    const branches = db.branches.filter(
      (b) => b.status === 'active' && (!branchId || b.id === branchId),
    )
    const scale = Math.max(branches.length, 1) / 3
    const now = Date.now()

    const dayValue = (ms: number) => {
      const rand = seededRandom(`${branchId ?? 'all'}:${dubaiDay(ms)}`)
      const weekday = new Date(ms + 4 * 3_600_000).getUTCDay()
      const weekend = weekday === 5 || weekday === 6 ? 1.35 : 1
      return Math.round((15500 + rand() * 7800) * weekend * scale * 100) / 100
    }

    const salesByDay = Array.from({ length: 7 }, (_, i) => {
      const ms = now - (6 - i) * DAY
      return { date: dubaiDay(ms), value: dayValue(ms) }
    })
    const today = salesByDay[6]!.value
    const yesterday = salesByDay[5]!.value
    const rand = seededRandom(`${branchId ?? 'all'}:${dubaiDay(now)}:kpi`)
    const orders = Math.round(today / (88 + rand() * 18))
    const prevOrders = Math.round(yesterday / (88 + rand() * 18))
    const totalTables = branches.reduce((s, b) => s + b.tablesCount, 0)
    const occupied = Math.round(totalTables * (0.45 + rand() * 0.4))
    const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 1000) / 10 : 0)

    const summary: DashboardSummary = {
      generatedAt: new Date().toISOString(),
      kpis: {
        sales: { value: today, change: pct(today, yesterday) },
        orders: { value: orders, change: pct(orders, prevOrders) },
        avgTicket: {
          value: Math.round((today / Math.max(orders, 1)) * 100) / 100,
          change: pct(today / Math.max(orders, 1), yesterday / Math.max(prevOrders, 1)),
        },
        occupancy: {
          value: totalTables ? Math.round((occupied / totalTables) * 1000) / 10 : 0,
          change: Math.round((rand() * 16 - 6) * 10) / 10,
          occupied,
          total: totalTables,
        },
      },
      salesByDay,
      topItems: MENU_ITEMS.map((item) => {
        const qty = Math.round((20 + rand() * 90) * scale)
        return {
          id: item.id,
          nameEn: item.nameEn,
          nameAr: item.nameAr,
          qty,
          revenue: qty * item.price,
        }
      })
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5),
      channels: (() => {
        const dineIn = 45 + Math.round(rand() * 15)
        const delivery = 20 + Math.round(rand() * 15)
        return { dineIn, delivery, takeaway: 100 - dineIn - delivery }
      })(),
    }
    return HttpResponse.json(summary)
  }),

  http.get(api('/notifications'), async ({ request }) => {
    await simulate()
    currentUser(request)
    // Stock, price and invoice alerts from the back office
    if (db.bo && syncAlertNotifications(db)) persist()
    // Kinds muted in Settings → Notifications are kept, just not shown
    const muted = new Set<string>(systemConfig().notifications.muted)
    return HttpResponse.json(db.notifications.filter((n) => !muted.has(n.kind)))
  }),

  http.post(api('/notifications/read-all'), async ({ request }) => {
    await simulate('write')
    currentUser(request)
    for (const n of db.notifications) n.read = true
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(api('/notifications/:id/read'), async ({ request, params }) => {
    await simulate('write')
    currentUser(request)
    const n = db.notifications.find((x) => x.id === params.id)
    if (!n) return fail(404, 'NOT_FOUND', 'Notification not found.')
    n.read = true
    persist()
    return new HttpResponse(null, { status: 204 })
  }),
]
