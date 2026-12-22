import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { ReviewsPage } from '@/features/reviews/components/reviews-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/reviews')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('customers.view'),
  component: ReviewsPage,
})
