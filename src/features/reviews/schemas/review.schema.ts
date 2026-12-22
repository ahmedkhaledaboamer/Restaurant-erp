export const REVIEW_SOURCES = ['storefront', 'google', 'talabat', 'deliveroo'] as const
export type ReviewSource = (typeof REVIEW_SOURCES)[number]

export interface Review {
  id: string
  source: ReviewSource
  orderId: string | null
  orderNumber: string | null
  customerId: string | null
  customerName: string
  branchId: string
  /** Overall 1–5 */
  rating: number
  food: number | null
  service: number | null
  comment: string
  createdAt: string
  reply: { text: string; by: string; at: string } | null
  resolved: boolean
  resolvedAt: string | null
}

export interface ReviewSummary {
  average: number
  count: number
  withComment: number
  unresolved: number
  distribution: Record<1 | 2 | 3 | 4 | 5, number>
  /** Weekly average rating, oldest first */
  trend: { week: string; average: number; count: number }[]
}
