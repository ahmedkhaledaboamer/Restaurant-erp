import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { ReservationsPage } from '@/features/reservations/components/reservations-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/reservations')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('reservations.view'),
  component: ReservationsPage,
})
