import { zodResolver } from '@hookform/resolvers/zod'
import { Save } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { ErrorState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Form, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { SelectField, TextField } from '@/features/employees/components/form-fields'
import { DEPARTMENTS } from '@/features/employees/schemas/employee.schema'
import { BlockSkeleton } from '@/features/employees/components/people-shared'
import { useHrRules, useSaveHrRules } from '@/features/payroll/api/use-payroll'
import { DAILY_WAGE_BASES, type HrRules } from '@/features/payroll/schemas/payroll.schema'
import { usePermission } from '@/hooks/use-permission'
import { SettingsSection } from './settings-section'

const num = (min: number, max: number) =>
  z.coerce.number({ invalid_type_error: 'validation.number' }).min(min).max(max)

const hrRulesSchema = z.object({
  overtimeRate: num(1, 3),
  lateToleranceMinutes: num(0, 60).int(),
  maxWeeklyHours: num(20, 84).int(),
  hoursPerDay: num(4, 12),
  tipsDepartments: z.array(z.enum(DEPARTMENTS)),
  gratuity: z.object({
    daysFirstFiveYears: num(0, 60),
    daysAfterFiveYears: num(0, 60),
    capYears: num(0, 10),
    minServiceYears: num(0, 5),
    dailyWageBasis: z.enum(DAILY_WAGE_BASES),
  }),
})
type Values = z.input<typeof hrRulesSchema>

/**
 * HR rules: overtime rate, late tolerance, scheduling limits, tips pool and the end-of-service
 * gratuity formula. Shown on the payroll screen; ready for the consolidated settings page.
 */
export function HrRulesSection() {
  const { t } = useTranslation()
  const rules = useHrRules()
  const save = useSaveHrRules()
  const canEdit = usePermission(['payroll.edit', 'settings.edit'], 'any')
  const form = useForm<Values, unknown, HrRules>({ resolver: zodResolver(hrRulesSchema) })
  const { reset } = form
  useEffect(() => {
    if (rules.data) reset(rules.data)
  }, [rules.data, reset])

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(values, { onSuccess: (saved) => reset(saved) }),
  )

  return (
    <SettingsSection
      id="hr-rules"
      title={t('hr.rules.title')}
      description={t('hr.rules.description')}
    >
      {rules.isPending ? (
        <BlockSkeleton rows={5} />
      ) : rules.isError ? (
        <ErrorState compact error={rules.error} onRetry={() => void rules.refetch()} />
      ) : (
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-6">
            <fieldset disabled={!canEdit} className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  control={form.control}
                  name="overtimeRate"
                  label={t('hr.rules.overtimeRate')}
                  description={t('hr.rules.overtimeRateHint')}
                  type="number"
                  step="0.05"
                  inputMode="decimal"
                />
                <TextField
                  control={form.control}
                  name="lateToleranceMinutes"
                  label={t('hr.rules.lateTolerance')}
                  description={t('hr.rules.lateToleranceHint')}
                  type="number"
                  inputMode="numeric"
                />
                <TextField
                  control={form.control}
                  name="hoursPerDay"
                  label={t('hr.rules.hoursPerDay')}
                  type="number"
                  step="0.5"
                  inputMode="decimal"
                />
                <TextField
                  control={form.control}
                  name="maxWeeklyHours"
                  label={t('hr.rules.maxWeeklyHours')}
                  description={t('hr.rules.maxWeeklyHoursHint')}
                  type="number"
                  inputMode="numeric"
                />
              </div>
              <FormField
                control={form.control}
                name="tipsDepartments"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('hr.rules.tipsDepartments')}</FormLabel>
                    <p className="text-xs text-muted-foreground">{t('hr.rules.tipsHint')}</p>
                    <div className="flex flex-wrap gap-4 pt-1">
                      {DEPARTMENTS.map((d) => {
                        const checked = (field.value ?? []).includes(d)
                        return (
                          <label key={d} className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) =>
                                field.onChange(
                                  v
                                    ? [...(field.value ?? []), d]
                                    : (field.value ?? []).filter((x) => x !== d),
                                )
                              }
                            />
                            {t(`hr.departments.${d}`)}
                          </label>
                        )
                      })}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="space-y-3 border-t pt-5">
                <h3 className="text-sm font-semibold">{t('hr.rules.gratuityTitle')}</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    control={form.control}
                    name="gratuity.daysFirstFiveYears"
                    label={t('hr.rules.daysFirstFive')}
                    type="number"
                    inputMode="numeric"
                  />
                  <TextField
                    control={form.control}
                    name="gratuity.daysAfterFiveYears"
                    label={t('hr.rules.daysAfterFive')}
                    type="number"
                    inputMode="numeric"
                  />
                  <TextField
                    control={form.control}
                    name="gratuity.capYears"
                    label={t('hr.rules.capYears')}
                    type="number"
                    inputMode="numeric"
                  />
                  <TextField
                    control={form.control}
                    name="gratuity.minServiceYears"
                    label={t('hr.rules.minServiceYears')}
                    type="number"
                    step="0.5"
                    inputMode="decimal"
                  />
                  <SelectField
                    control={form.control}
                    name="gratuity.dailyWageBasis"
                    label={t('hr.rules.dailyWageBasis')}
                    className="sm:col-span-2"
                    options={DAILY_WAGE_BASES.map((b) => ({
                      value: b,
                      label: t(`hr.rules.basis.${b}`),
                    }))}
                  />
                </div>
                <p
                  role="note"
                  className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs"
                >
                  {t('hr.gratuity.legalNote')}
                </p>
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
export { HrRulesSection as HrRulesSettingsSection }
