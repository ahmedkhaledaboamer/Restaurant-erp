import { zodResolver } from '@hookform/resolvers/zod'
import { Save } from 'lucide-react'
import { useEffect } from 'react'
import { type DefaultValues, type FieldValues, type Path, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { ErrorState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  type BackOfficeSettings,
  backOfficeSettingsSchema,
} from '@/features/inventory/schemas/inventory.schema'
import type { OpsSettings } from '@/features/orders/schemas/ops.schema'
import { useBoSettings, useUpdateBoSettings } from '@/features/recipes/api/use-recipes'
import { usePermission } from '@/hooks/use-permission'
import { useOpsLimits, useUpdateOpsLimits } from '../api/use-system-config'
import { SettingsSection } from './settings-section'

const amount = (max: number) =>
  z.coerce
    .number({ invalid_type_error: 'validation.number' })
    .min(0, 'validation.min0')
    .max(max, 'validation.number')

const opsLimitsSchema = z.object({
  discountLimitPercent: amount(100),
  discountLimitAmount: amount(100_000),
  shiftDifferenceThreshold: amount(100_000),
  cashOutLimit: amount(100_000),
})

type Unit = '%' | 'AED' | 'days'

function NumberFields<T extends FieldValues>({
  fields,
  disabled,
  label,
  hint,
}: {
  fields: readonly (readonly [Path<T>, Unit])[]
  disabled: boolean
  label: (name: string) => string
  hint: (name: string) => string
}) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map(([name, unit]) => (
        <FormField<T>
          key={name}
          name={name}
          render={({ field }) => (
            <FormItem>
              <FormLabel>{label(name)}</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  className="num"
                  disabled={disabled}
                  trailing={
                    <span className="me-2 text-xs text-muted-foreground">
                      {t(`bo.settings.units.${unit}`)}
                    </span>
                  }
                  {...field}
                  value={(field.value as number | string | undefined) ?? ''}
                />
              </FormControl>
              <FormDescription>{hint(name)}</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      ))}
    </div>
  )
}

function SectionSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2" aria-busy>
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-16" />
      ))}
    </div>
  )
}

/** Manager-PIN limits on the POS (Phase 3 settings). */
function PosLimitsSection() {
  const { t } = useTranslation()
  const canEdit = usePermission('settings.edit')
  const query = useOpsLimits()
  const save = useUpdateOpsLimits()
  const form = useForm<OpsSettings>({ resolver: zodResolver(opsLimitsSchema) })
  useEffect(() => {
    if (query.data) form.reset(query.data)
  }, [query.data, form])

  return (
    <SettingsSection
      id="settings-pos-limits"
      title={t('settings.limits.posTitle')}
      description={t('settings.limits.posDescription')}
    >
      {query.isPending ? (
        <SectionSkeleton />
      ) : query.isError ? (
        <ErrorState compact error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Form {...form}>
          <form
            onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}
            className="space-y-5"
            noValidate
          >
            <NumberFields<OpsSettings>
              fields={[
                ['discountLimitPercent', '%'],
                ['discountLimitAmount', 'AED'],
                ['shiftDifferenceThreshold', 'AED'],
                ['cashOutLimit', 'AED'],
              ]}
              disabled={!canEdit}
              label={(name) => t(`settings.limits.fields.${name}`)}
              hint={(name) => t(`settings.limits.hints.${name}`)}
            />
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

/** Food-cost, purchasing and stock thresholds (Phase 4 back-office settings). */
function BackOfficeThresholdsSection() {
  const { t } = useTranslation()
  const canEdit = usePermission(['inventory.approve', 'purchasing.approve', 'menu.approve'], 'any')
  const query = useBoSettings()
  const save = useUpdateBoSettings()
  const form = useForm<BackOfficeSettings>({ resolver: zodResolver(backOfficeSettingsSchema) })
  useEffect(() => {
    if (!query.data) return
    const { vatPercent: _v, pricesIncludeVat: _p, ...values } = query.data
    form.reset(values as DefaultValues<BackOfficeSettings>)
  }, [query.data, form])

  return (
    <SettingsSection
      id="settings-bo-thresholds"
      title={t('settings.limits.boTitle')}
      description={t('settings.limits.boDescription')}
    >
      {query.isPending ? (
        <SectionSkeleton />
      ) : query.isError ? (
        <ErrorState compact error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Form {...form}>
          <form
            onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}
            className="space-y-5"
            noValidate
          >
            <NumberFields<BackOfficeSettings>
              fields={[
                ['costThresholdPct', '%'],
                ['targetCostPct', '%'],
                ['poApprovalThreshold', 'AED'],
                ['priceIncreaseAlertPct', '%'],
                ['expiryWarningDays', 'days'],
              ]}
              disabled={!canEdit}
              label={(name) => t(`bo.settings.fields.${name}`)}
              hint={(name) => t(`bo.settings.hints.${name}`)}
            />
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

/** Settings → Limits & thresholds: approval limits on the till and cost / stock alerts. */
export function LimitsPage() {
  return (
    <div className="space-y-8">
      <PosLimitsSection />
      <BackOfficeThresholdsSection />
    </div>
  )
}
