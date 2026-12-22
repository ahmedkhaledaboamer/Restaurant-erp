import { Gift, LayoutGrid, ListTree, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ModuleTabs } from '@/components/back-office/module-tabs'

export type MenuTab = 'items' | 'categories' | 'modifiers' | 'deals'

export function MenuTabs({ active }: { active: MenuTab }) {
  const { t } = useTranslation()
  return (
    <ModuleTabs
      label={t('nav.menu')}
      active={active}
      tabs={[
        { key: 'items', to: '/menu-management', icon: LayoutGrid, label: t('bo.menu.tabs.items') },
        {
          key: 'categories',
          to: '/menu-management/categories',
          icon: ListTree,
          label: t('bo.menu.tabs.categories'),
        },
        {
          key: 'modifiers',
          to: '/menu-management/modifiers',
          icon: SlidersHorizontal,
          label: t('bo.menu.tabs.modifiers'),
        },
        { key: 'deals', to: '/menu-management/deals', icon: Gift, label: t('bo.menu.tabs.deals') },
      ]}
    />
  )
}
