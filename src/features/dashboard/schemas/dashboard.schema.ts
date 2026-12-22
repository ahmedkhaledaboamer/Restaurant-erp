export interface KpiValue {
  value: number
  /** Percentage change vs. previous period (e.g. 12.4 = +12.4%) */
  change: number
}

export interface DashboardSummary {
  generatedAt: string
  kpis: {
    sales: KpiValue
    orders: KpiValue
    avgTicket: KpiValue
    occupancy: KpiValue & { occupied: number; total: number }
  }
  /** Last 7 days, oldest first */
  salesByDay: { date: string; value: number }[]
  topItems: { id: string; nameEn: string; nameAr: string; qty: number; revenue: number }[]
  channels: { dineIn: number; takeaway: number; delivery: number }
}
