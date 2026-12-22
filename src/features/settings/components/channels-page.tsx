import { Plus, X } from 'lucide-react'
import { useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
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
import { Switch } from '@/components/ui/switch'
import {
  type ChannelsConfig,
  channelsConfigSchema,
  ORDER_CHANNELS,
  PAYMENT_OPTIONS,
} from '../schemas/system-config.schema'
import { ConfigSectionPage, useSectionForm } from './config-form'
import { SettingsSection } from './settings-section'

function RootError({ message }: { message?: string }) {
  const { t } = useTranslation()
  if (!message) return null
  return (
    <p role="alert" className="text-xs font-medium text-destructive">
      {t(message)}
    </p>
  )
}

function ChannelsForm({ value }: { value: ChannelsConfig }) {
  const { t } = useTranslation()
  const { form, disabled, onSubmit, bar } = useSectionForm('channels', channelsConfigSchema, value)
  const aggregatorOn = useWatch({ control: form.control, name: 'orderTypes.aggregator' })
  const onlinePayments = useWatch({ control: form.control, name: 'payments.online' })
  const errors = form.formState.errors

  const switchField = (
    name: `orderTypes.${string}` | `payments.${string}`,
    label: string,
    hint?: string,
    off?: boolean,
  ) => (
    <FormField
      key={name}
      control={form.control}
      name={name as 'orderTypes.dineIn'}
      render={({ field }) => (
        <FormItem className="flex flex-row items-center justify-between gap-4 space-y-0 rounded-lg border p-3">
          <div className="min-w-0 space-y-0.5">
            <FormLabel>{label}</FormLabel>
            {hint && <FormDescription className="text-sm">{hint}</FormDescription>}
            <FormMessage />
          </div>
          <FormControl>
            <Switch
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              disabled={disabled || off}
            />
          </FormControl>
        </FormItem>
      )}
    />
  )

  return (
    <Form {...form}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-8 pb-20" noValidate>
        <SettingsSection
          id="settings-order-types"
          title={t('settings.channels.typesTitle')}
          description={t('settings.channels.typesDescription')}
        >
          <div className="grid gap-2">
            {ORDER_CHANNELS.map((c) =>
              switchField(
                `orderTypes.${c}`,
                t(`settings.channels.types.${c}`),
                t(`settings.channels.types.${c}Hint`),
              ),
            )}
          </div>
          <RootError message={errors.orderTypes?.message} />
        </SettingsSection>

        <SettingsSection
          id="settings-aggregators"
          title={t('settings.channels.aggregatorsTitle')}
          description={t('settings.channels.aggregatorsDescription')}
        >
          <div className="space-y-2">
            {value.aggregators.map((a, i) => (
              <div
                key={a.id}
                className="grid items-center gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_200px_auto]"
              >
                <span className="text-sm font-medium">{t(`ops.source.${a.id}`)}</span>
                <FormField
                  control={form.control}
                  name={`aggregators.${i}.storeId`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="sr-only">
                        {t('settings.channels.storeId', { name: t(`ops.source.${a.id}`) })}
                      </FormLabel>
                      <FormControl>
                        <Input
                          dir="ltr"
                          className="font-mono"
                          placeholder={t('settings.channels.storeIdPlaceholder')}
                          disabled={disabled || !aggregatorOn}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`aggregators.${i}.enabled`}
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center gap-2 space-y-0">
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          disabled={disabled || !aggregatorOn}
                          aria-label={t('settings.channels.acceptFrom', {
                            name: t(`ops.source.${a.id}`),
                          })}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
            ))}
          </div>
          {!aggregatorOn && (
            <p className="text-sm text-muted-foreground">{t('settings.channels.aggregatorsOff')}</p>
          )}
        </SettingsSection>

        <SettingsSection
          id="settings-payments"
          title={t('settings.channels.paymentsTitle')}
          description={t('settings.channels.paymentsDescription')}
        >
          <div className="grid gap-2">
            {PAYMENT_OPTIONS.map((p) =>
              switchField(
                `payments.${p}`,
                t(`settings.channels.payments.${p}`),
                t(`settings.channels.payments.${p}Hint`),
                p === 'wallets' && !onlinePayments,
              ),
            )}
          </div>
          <RootError message={errors.payments?.message} />
          <FormField
            control={form.control}
            name="cardTerminal"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('settings.channels.cardTerminal')}</FormLabel>
                <FormControl>
                  <Input disabled={disabled} {...field} />
                </FormControl>
                <FormDescription>{t('settings.channels.cardTerminalHint')}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </SettingsSection>

        <SettingsSection
          id="settings-tips"
          title={t('settings.channels.tipsTitle')}
          description={t('settings.channels.tipsDescription')}
        >
          <FormField
            control={form.control}
            name="tipPresets"
            render={({ field }) => {
              const presets = field.value
              const set = (next: number[]) => field.onChange(next)
              return (
                <FormItem>
                  <FormLabel>{t('settings.channels.tipPresets')}</FormLabel>
                  <div className="flex flex-wrap items-center gap-2">
                    {presets.map((rate, i) => (
                      <div key={i} className="flex items-center gap-1">
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={30}
                          className="num w-20"
                          value={Number.isNaN(rate) ? '' : rate}
                          onChange={(e) =>
                            set(presets.map((r, k) => (k === i ? e.target.valueAsNumber : r)))
                          }
                          disabled={disabled}
                          aria-label={t('settings.channels.tipPreset', { n: i + 1 })}
                          trailing={<span className="me-2 text-sm text-muted-foreground">%</span>}
                        />
                        {presets.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-9"
                            disabled={disabled}
                            onClick={() => set(presets.filter((_, k) => k !== i))}
                            aria-label={t('settings.channels.removeTip', { rate })}
                          >
                            <X />
                          </Button>
                        )}
                      </div>
                    ))}
                    {presets.length < 4 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={disabled}
                        onClick={() => set([...presets, 20])}
                      >
                        <Plus />
                        {t('settings.channels.addTip')}
                      </Button>
                    )}
                  </div>
                  <FormDescription>{t('settings.channels.tipPresetsHint')}</FormDescription>
                  <FormMessage />
                </FormItem>
              )
            }}
          />
        </SettingsSection>
        {bar}
      </form>
    </Form>
  )
}

export function ChannelsPage() {
  return (
    <ConfigSectionPage section="channels" sections={4}>
      {(value) => <ChannelsForm value={value} />}
    </ConfigSectionPage>
  )
}
