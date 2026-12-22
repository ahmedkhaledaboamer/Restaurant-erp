import { usePermission } from '@/hooks/use-permission'
import { ApprovalHost } from './approval-host'
import { OfflineSync } from './offline-sync'

/** Background pieces of the operations screens, mounted once in the staff shell. */
export function OpsRuntime() {
  const canOperate = usePermission(['pos.view', 'tables.view', 'orders.view', 'kds.view'], 'any')
  if (!canOperate) return null
  return (
    <>
      <ApprovalHost />
      <OfflineSync />
    </>
  )
}
