import { useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/components/ui/checkbox'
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
import type { NotificationKind } from '@/features/notifications/schemas/notification.schema'
import {
  NOTIFICATION_GROUPS,
  type NotificationPrefs,
  notificationPrefsSchema,
} from '../schemas/system-config.schema'
import { ConfigSectionPage, useSectionForm } from './config-form'
import { SettingsSection } from './settings-section'

function NotificationsForm({ value }: { value: NotificationPrefs }) {
  const { t } = useTranslation()
  const { form, disabled, onSubmit, bar } = useSectionForm(
    'notifications',
    notificationPrefsSchema,
    value,
  )
  const dailySummary = useWatch({ control: form.control, name: 'dailySummary' })

  const channel = (name: 'email' | 'whatsapp' | 'dailySummary') => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="flex flex-row items-center justify-between gap-4 space-y-0 rounded-lg border p-3">
          <div className="min-w-0 space-y-0.5">
            <FormLabel>{t(`settings.notifications.${name}`)}</FormLabel>
            <FormDescription className="text-sm">
              {t(`settings.notifications.${name}Hint`)}
            </FormDescription>
          </div>
          <FormControl>
            <Switch checked={field.value} onCheckedChange={field.onChange} disabled={disabled} />
          </FormControl>
        </FormItem>
      )}
    />
  )

  return (
    <Form {...form}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-8 pb-20" noValidate>
        <SettingsSection
          id="settings-alerts"
          title={t('settings.notifications.alertsTitle')}
          description={t('settings.notifications.alertsDescription')}
        >
          <FormField
            control={form.control}
            name="muted"
            render={({ field }) => {
              const muted = new Set<NotificationKind>(field.value)
              const toggle = (kind: NotificationKind, on: boolean) => {
                const next = new Set(muted)
                if (on) next.delete(kind)
                else next.add(kind)
                field.onChange([...next])
              }
              return (
                <FormItem className="space-y-5">
                  {NOTIFICATION_GROUPS.map((group) => (
                    <fieldset key={group.key} className="space-y-2">
                      <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t(`settings.notifications.groups.${group.key}`)}
                      </legend>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {group.kinds.map((kind) => {
                          const id = `notify-${kind}`
                          return (
                            <label
                              key={kind}
                              htmlFor={id}
                              className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm has-[:disabled]:cursor-not-allowed"
                            >
                              <Checkbox
                                id={id}
                                checked={!muted.has(kind)}
                                onCheckedChange={(v) => toggle(kind, v === true)}
                                disabled={disabled}
                              />
                              {t(`settings.notifications.kinds.${kind}`)}
                            </label>
                          )
                        })}
                      </div>
                    </fieldset>
                  ))}
                  <FormMessage />
                </FormItem>
              )
            }}
          />
        </SettingsSection>

        <SettingsSection
          id="settings-notify-channels"
          title={t('settings.notifications.channelsTitle')}
          description={t('settings.notifications.channelsDescription')}
        >
          <div className="grid gap-2">
            {channel('email')}
            {channel('whatsapp')}
            {channel('dailySummary')}
          </div>
          <FormField
            control={form.control}
            name="dailySummaryTime"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('settings.notifications.dailySummaryTime')}</FormLabel>
                <FormControl>
                  <Input
                    type="time"
                    dir="ltr"
                    className="num max-w-40"
                    disabled={disabled || !dailySummary}
                    {...field}
                  />
                </FormControl>
                <FormDescription>
                  {t('settings.notifications.dailySummaryTimeHint')}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </SettingsSection>
        {bar}
      </form>
    </Form>
  )
}

export function NotificationPrefsPage() {
  return (
    <ConfigSectionPage section="notifications">
      {(value) => <NotificationsForm value={value} />}
    </ConfigSectionPage>
  )
}
