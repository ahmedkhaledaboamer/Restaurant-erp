import { useQueryClient } from '@tanstack/react-query'
import { settingsKeys } from '../api/use-settings'
import { RestaurantProfilePage } from './restaurant-profile-page'
import { VatSettingsSection } from './vat-settings-section'

/**
 * Settings → Tax & charges. The TRN, VAT rate and return periods are edited by the VAT section
 * (shared with Accounting → VAT); service charge and VAT-inclusive pricing by the profile form.
 */
export function TaxChargesPage() {
  const qc = useQueryClient()
  return (
    <div className="space-y-8">
      <VatSettingsSection
        onSaved={() => void qc.invalidateQueries({ queryKey: settingsKeys.profile })}
      />
      <RestaurantProfilePage part="tax" />
    </div>
  )
}
