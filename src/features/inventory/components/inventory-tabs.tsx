import { ArrowLeftRight, Bell, ClipboardList, Gauge, Package, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ModuleTabs } from '@/components/back-office/module-tabs'
import { usePermission } from '@/hooks/use-permission'
import { useStockAlerts } from '../api/use-inventory'

export type InventoryTab = 'stock' | 'transfers' | 'counts' | 'waste' | 'usage' | 'alerts'

export function InventoryTabs({ active }: { active: InventoryTab }) {
  const { t } = useTranslation()
  const canAlerts = usePermission(['inventory.view', 'purchasing.view'], 'any')
  const alerts = useStockAlerts(canAlerts)
  const unread = alerts.data?.filter((a) => !a.read).length ?? 0

  return (
    <ModuleTabs
      label={t('nav.inventory')}
      active={active}
      tabs={[
        {
          key: 'stock',
          to: '/inventory',
          icon: Package,
          label: t('bo.inventory.tabs.stock'),
          permission: 'inventory.view',
        },
        {
          key: 'transfers',
          to: '/inventory/transfers',
          icon: ArrowLeftRight,
          label: t('bo.inventory.tabs.transfers'),
          permission: 'inventory.view',
        },
        {
          key: 'counts',
          to: '/inventory/counts',
          icon: ClipboardList,
          label: t('bo.inventory.tabs.counts'),
          permission: 'inventory.view',
        },
        {
          key: 'waste',
          to: '/inventory/waste',
          icon: Trash2,
          label: t('bo.inventory.tabs.waste'),
          permission: 'inventory.view',
        },
        {
          key: 'usage',
          to: '/inventory/usage',
          icon: Gauge,
          label: t('bo.inventory.tabs.usage'),
          permission: 'inventory.view',
        },
        {
          key: 'alerts',
          to: '/inventory/alerts',
          icon: Bell,
          label: t('bo.inventory.tabs.alerts'),
          permission: ['inventory.view', 'purchasing.view'],
          badge: unread,
        },
      ]}
    />
  )
}
