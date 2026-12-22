import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePeopleMutation } from '@/features/employees/api/mutation'
import i18n from '@/lib/i18n'
import { reviewsApi, type RangeQuery } from '@/services/api'
import type { ListQuery } from '@/services/api/types'

export const reviewKeys = {
  all: ['reviews'] as const,
  list: (query: ListQuery) => [...reviewKeys.all, 'list', query] as const,
  summary: (q: RangeQuery) => [...reviewKeys.all, 'summary', q] as const,
}

export const useReviews = (query: ListQuery) =>
  useQuery({
    queryKey: reviewKeys.list(query),
    queryFn: ({ signal }) => reviewsApi.list(query, signal),
    placeholderData: keepPreviousData,
  })

export const fetchAllReviews = (query: ListQuery) =>
  reviewsApi.list({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

/** Rating average, distribution and weekly trend — also for dashboards. */
export const useReviewSummary = (q: RangeQuery, enabled = true) =>
  useQuery({
    queryKey: reviewKeys.summary(q),
    queryFn: () => reviewsApi.summary(q),
    placeholderData: keepPreviousData,
    enabled,
  })

export const useReplyReview = () =>
  usePeopleMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => reviewsApi.reply(id, text),
    invalidate: [reviewKeys.all],
    success: 'crm.reviews.toast.replied',
  })

export const useResolveReview = () =>
  usePeopleMutation({
    mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) =>
      reviewsApi.resolve(id, resolved),
    invalidate: [reviewKeys.all],
    success: (r) => (r.resolved ? i18n.t('crm.reviews.toast.resolved') : null),
  })
