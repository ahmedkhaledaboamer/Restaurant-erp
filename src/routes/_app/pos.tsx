import { createFileRoute } from '@tanstack/react-router'
import { PosPage } from '@/features/pos/components/pos-page'
import { requirePermission } from '@/lib/route-guards'

interface PosSearch {
  orderId?: string
  tableId?: string
  from?: 'waiter'
}

export const Route = createFileRoute('/_app/pos')({
  validateSearch: (search: Record<string, unknown>): PosSearch => ({
    orderId: typeof search.orderId === 'string' ? search.orderId : undefined,
    tableId: typeof search.tableId === 'string' ? search.tableId : undefined,
    from: search.from === 'waiter' ? 'waiter' : undefined,
  }),
  beforeLoad: requirePermission('pos.view'),
  staticData: { chrome: 'focus' },
  component: PosPage,
})
