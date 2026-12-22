import { FileText, PackageCheck, RotateCcw, ShoppingCart, Sparkles, Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ModuleTabs } from '@/components/back-office/module-tabs'

export type PurchasingTab = 'orders' | 'reorder' | 'receipts' | 'invoices' | 'payments' | 'returns'

export function PurchasingTabs({ active }: { active: PurchasingTab }) {
  const { t } = useTranslation()
  return (
    <ModuleTabs
      label={t('nav.purchasing')}
      active={active}
      tabs={[
        {
          key: 'orders',
          to: '/purchasing',
          icon: ShoppingCart,
          label: t('bo.purchasing.tabs.orders'),
        },
        {
          key: 'reorder',
          to: '/purchasing/reorder',
          icon: Sparkles,
          label: t('bo.purchasing.tabs.reorder'),
        },
        {
          key: 'receipts',
          to: '/purchasing/receipts',
          icon: PackageCheck,
          label: t('bo.purchasing.tabs.receipts'),
        },
        {
          key: 'invoices',
          to: '/purchasing/invoices',
          icon: FileText,
          label: t('bo.purchasing.tabs.invoices'),
        },
        {
          key: 'payments',
          to: '/purchasing/payments',
          icon: Wallet,
          label: t('bo.purchasing.tabs.payments'),
        },
        {
          key: 'returns',
          to: '/purchasing/returns',
          icon: RotateCcw,
          label: t('bo.purchasing.tabs.returns'),
        },
      ]}
    />
  )
}
