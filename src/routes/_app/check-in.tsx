import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { CheckInPage } from '@/features/attendance/components/check-in-page'

export const Route = createFileRoute('/_app/check-in')({
  validateSearch: validateTableSearch,
  component: CheckInPage,
})
