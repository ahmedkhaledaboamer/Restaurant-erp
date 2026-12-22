import { Link } from '@tanstack/react-router'
import { HandCoins } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { HrRulesSettingsSection } from './hr-rules-section'
import { LoyaltySettingsSection } from './loyalty-program-section'

/** Settings → HR & tips: payroll rules and how the tip pool is shared (5A's section). */
export function HrSettingsPage() {
  const { t } = useTranslation()
  return (
    <div className="space-y-6">
      <HrRulesSettingsSection />
      <p className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
        <HandCoins className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          {t('settings.hr.tipsNote')}{' '}
          <Link to="/settings/channels" className="font-medium text-primary hover:underline">
            {t('settings.tabs.channels')}
          </Link>
        </span>
      </p>
    </div>
  )
}

/** Settings → Loyalty: earning and redemption rules (5A's section). */
export function LoyaltySettingsPage() {
  return <LoyaltySettingsSection />
}
