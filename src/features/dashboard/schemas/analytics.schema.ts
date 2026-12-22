/**
 * Analytics data layer: every figure the dashboard and the reports center show, computed by
 * the API from the same records (orders and payments, recipes, stock, payroll, expenses).
 * Money is AED; "net" means after discounts and refunds, excluding VAT.
 */
import type {
  Aggregator,
  PosOrderType,
  Station,
  TenderMethod,
} from '@/features/orders/schemas/order.schema'
import type { MenuClass } from '@/features/reports/lib/menu-engineering'

export const COMPARE_MODES = ['previous', 'lastYear', 'none'] as const
export type CompareMode = (typeof COMPARE_MODES)[number]

export interface AnalyticsParams {
  /** yyyy-MM-dd, Asia/Dubai, inclusive */
  from: string
  to: string
  /** null / undefined = all branches the user can see */
  branchId?: string | null
  compare?: CompareMode
}

export interface AnalyticsPeriod {
  from: string
  to: string
  days: number
}

export interface SalesKpis {
  /** After discounts and refunds, excl. VAT; includes service charge and delivery fees */
  netSales: number
  /** Menu value of what was sold, incl. VAT, before discounts */
  grossSales: number
  discounts: number
  refunds: number
  vat: number
  tips: number
  serviceCharge: number
  deliveryFees: number
  orders: number
  /** netSales / orders */
  averageTicket: number
  guests: number
  voids: number
  /** Recipe cost of everything sold (theoretical food cost) */
  foodCost: number
  foodCostPct: number | null
  /** null until payroll data covers the period */
  labourCost: number | null
  labourCostPct: number | null
  /** Operating expenses excl. VAT (rent, utilities, marketing…), salaries excluded */
  operatingExpenses: number
  /** netSales − foodCost */
  grossProfit: number
  /** grossProfit − labour − operating expenses; null without labour data */
  netProfit: number | null
}

export interface LiveStatus {
  at: string
  openTables: number
  totalTables: number
  guestsSeated: number
  activeOrders: number
  pendingDeliveries: number
  kitchenQueue: number
}

export interface KpiResponse {
  period: AnalyticsPeriod
  comparePeriod: AnalyticsPeriod | null
  current: SalesKpis
  comparison: SalesKpis | null
  live: LiveStatus
  /** Which inputs were available (labour comes from payroll) */
  sources: {
    labour: boolean
    /** Some of the labour cost is estimated (months or branches without an approved payroll run) */
    labourEstimated: boolean
    expenses: boolean
    foodCost: boolean
  }
}

export interface TrendPoint {
  date: string
  netSales: number
  orders: number
  guests: number
  /** The matching day of the comparison period */
  compareDate: string | null
  compareNetSales: number | null
  compareOrders: number | null
}

export interface TrendResponse {
  period: AnalyticsPeriod
  comparePeriod: AnalyticsPeriod | null
  points: TrendPoint[]
}

export interface HourlyResponse {
  period: AnalyticsPeriod
  byHour: { hour: number; netSales: number; orders: number; compareNetSales: number | null }[]
  /** Totals for each weekday (0 = Monday) × hour, plus how many of each weekday the period has */
  heatmap: { weekday: number; hour: number; netSales: number; orders: number }[]
  weekdays: number[]
}

export interface MixResponse {
  period: AnalyticsPeriod
  channels: { type: PosOrderType; orders: number; netSales: number; share: number }[]
  aggregators: { aggregator: Aggregator; orders: number; netSales: number; share: number }[]
  payments: { method: TenderMethod | 'aggregator'; amount: number; share: number }[]
  categories: {
    categoryId: string
    nameEn: string
    nameAr: string
    qty: number
    netSales: number
    foodCost: number
    share: number
  }[]
}

export interface ItemPerformance {
  /** itemId or itemId:sizeId */
  key: string
  itemId: string
  sizeId: string | null
  nameEn: string
  nameAr: string
  sizeNameEn: string | null
  sizeNameAr: string | null
  categoryId: string
  qty: number
  netSales: number
  foodCost: number
  /** Net price per portion (excl. VAT) */
  unitPrice: number
  unitCost: number
  unitMargin: number
  margin: number
  marginPct: number | null
  class: MenuClass
  mixPct: number
}

export interface ItemsResponse {
  period: AnalyticsPeriod
  items: ItemPerformance[]
  popularityThreshold: number
  marginThreshold: number
}

export interface PrepTimeResponse {
  period: AnalyticsPeriod
  /** Minutes from kitchen ticket to ready, averaged over items */
  averageMinutes: number | null
  items: number
  byStation: { station: Station; averageMinutes: number; items: number }[]
  byHour: { hour: number; averageMinutes: number; items: number }[]
  byDay: { date: string; averageMinutes: number | null }[]
}

export interface ForecastResponse {
  branchId: string | null
  /** Average of the same weekday over the previous four weeks */
  days: { date: string; weekday: number; netSales: number; orders: number; guests: number }[]
}

export interface DailySales {
  date: string
  branchId: string
  netSales: number
  orders: number
  guests: number
  /** Menu value incl. VAT, before discounts */
  grossSales: number
  discounts: number
  refunds: number
  /** Value of items voided after being sent to the kitchen */
  voids: number
  /** Output VAT net of refunds */
  vat: number
  tips: number
}
