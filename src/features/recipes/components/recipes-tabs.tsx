import { ChefHat, FlaskConical, PieChart } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ModuleTabs } from '@/components/back-office/module-tabs'

export function RecipesTabs({ active }: { active: 'costing' | 'preps' | 'whatIf' }) {
  const { t } = useTranslation()
  return (
    <ModuleTabs
      label={t('nav.recipes')}
      active={active}
      tabs={[
        { key: 'costing', to: '/recipes', icon: PieChart, label: t('bo.recipes.tabs.costing') },
        { key: 'preps', to: '/recipes/preps', icon: ChefHat, label: t('bo.recipes.tabs.preps') },
        {
          key: 'whatIf',
          to: '/recipes/what-if',
          icon: FlaskConical,
          label: t('bo.recipes.tabs.whatIf'),
        },
      ]}
    />
  )
}
