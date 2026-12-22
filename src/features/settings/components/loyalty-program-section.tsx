import { zodResolver } from '@hookform/resolvers/zod'
import { Save } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'
import { SwitchField, TextField } from '@/features/employees/components/form-fields'
import { BlockSkeleton } from '@/features/employees/components/people-shared'
import { useLoyaltySettings, useSaveLoyaltySettings } from '@/features/loyalty/api/use-loyalty'
import {
  type LoyaltySettings,
  type LoyaltySettingsValues,
  loyaltySettingsSchema,
} from '@/features/loyalty/schemas/loyalty.schema'
import { usePermission } from '@/hooks/use-permission'
import { SettingsSection } from './settings-section'

/**
 * Loyalty program: earn and redeem rates, expiry, welcome points and the tier ladder
 * (thresholds, multipliers, benefits EN/AR). Used on /loyalty; ready for the settings page.
 */
export function LoyaltyProgramSection() {
  const { t } = useTranslation()
  const settings = useLoyaltySettings()
  const save = useSaveLoyaltySettings()
  const canEdit = usePermission(['loyalty.edit', 'settings.edit'], 'any')
  const form = useForm<LoyaltySettingsValues, unknown, LoyaltySettings>({
    resolver: zodResolver(loyaltySettingsSchema),
  })
  const { reset } = form
  useEffect(() => {
    if (settings.data) reset(settings.data)
  }, [settings.data, reset])
  const tiers = form.watch('tiers') ?? []
  const onSubmit = form.handleSubmit((values) => {
    const ordered = values.tiers.every(
      (tier, i) => i === 0 || tier.threshold > values.tiers[i - 1]!.threshold,
    )
    if (!ordered) {
      form.setError(`tiers.${values.tiers.length - 1}.threshold`, {
        message: 'crm.loyalty.tierOrder',
      })
      return
    }
    save.mutate(values, { onSuccess: (saved) => reset(saved) })
  })

  return (
    <SettingsSection
      id="loyalty-program"
      title={t('crm.loyalty.settingsTitle')}
      description={t('crm.loyalty.settingsDescription')}
    >
      {settings.isPending ? (
        <BlockSkeleton rows={5} />
      ) : settings.isError ? (
        <ErrorState compact error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-6">
            <fieldset disabled={!canEdit} className="space-y-6">
              <SwitchField
                control={form.control}
                name="enabled"
                label={t('crm.loyalty.enabled')}
                description={t('crm.loyalty.enabledHint')}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  control={form.control}
                  name="pointsPerAed"
                  label={t('crm.loyalty.pointsPerAed')}
                  description={t('crm.loyalty.pointsPerAedHint')}
                  type="number"
                  step="0.5"
                  inputMode="decimal"
                />
                <TextField
                  control={form.control}
                  name="pointsPerAedRedeemed"
                  label={t('crm.loyalty.pointsPerAedRedeemed')}
                  description={t('crm.loyalty.pointsPerAedRedeemedHint')}
                  type="number"
                  inputMode="numeric"
                />
                <TextField
                  control={form.control}
                  name="expiryMonths"
                  label={t('crm.loyalty.expiryMonths')}
                  description={t('crm.loyalty.expiryMonthsHint')}
                  type="number"
                  inputMode="numeric"
                />
                <TextField
                  control={form.control}
                  name="welcomePoints"
                  label={t('crm.loyalty.welcomePoints')}
                  type="number"
                  inputMode="numeric"
                />
              </div>
              <div className="space-y-3 border-t pt-5">
                <h3 className="text-sm font-semibold">{t('crm.loyalty.tiersTitle')}</h3>
                {tiers.map((tier, i) => (
                  <div key={tier.key} className="space-y-3 rounded-lg border p-3">
                    <div className="text-sm font-medium">{t(`crm.tiers.${tier.key}`)}</div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <TextField
                        control={form.control}
                        name={`tiers.${i}.threshold`}
                        label={t('crm.loyalty.threshold')}
                        type="number"
                        inputMode="numeric"
                      />
                      <TextField
                        control={form.control}
                        name={`tiers.${i}.multiplier`}
                        label={t('crm.loyalty.multiplier')}
                        type="number"
                        step="0.25"
                        inputMode="decimal"
                      />
                      <TextField
                        control={form.control}
                        name={`tiers.${i}.benefitsEn`}
                        label={t('crm.loyalty.benefitsEn')}
                        dir="ltr"
                      />
                      <TextField
                        control={form.control}
                        name={`tiers.${i}.benefitsAr`}
                        label={t('crm.loyalty.benefitsAr')}
                        dir="rtl"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>
            {canEdit && (
              <div className="flex justify-end">
                <Button type="submit" loading={save.isPending} disabled={!form.formState.isDirty}>
                  <Save />
                  {t('common.saveChanges')}
                </Button>
              </div>
            )}
          </form>
        </Form>
      )}
    </SettingsSection>
  )
}

/** Alias for the consolidated settings page. */
export { LoyaltyProgramSection as LoyaltySettingsSection }
