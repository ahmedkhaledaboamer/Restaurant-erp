import { createFileRoute } from '@tanstack/react-router'
import { KdsPage } from '@/features/kds/components/kds-page'
import {
  KDS_STATIONS,
  KDS_VIEWS,
  type KdsStation,
  type KdsView,
} from '@/features/kds/schemas/kds.schema'
import { requirePermission } from '@/lib/route-guards'

interface KdsSearch {
  station?: KdsStation
  view?: KdsView
}

export const Route = createFileRoute('/_app/kds')({
  validateSearch: (search: Record<string, unknown>): KdsSearch => ({
    station: KDS_STATIONS.includes(search.station as KdsStation)
      ? (search.station as KdsStation)
      : undefined,
    view: KDS_VIEWS.includes(search.view as KdsView) ? (search.view as KdsView) : undefined,
  }),
  beforeLoad: requirePermission('kds.view'),
  staticData: { chrome: 'focus' },
  component: KdsPage,
})
