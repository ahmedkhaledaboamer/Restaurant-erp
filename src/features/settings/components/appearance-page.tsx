import { Link } from '@tanstack/react-router'
import { Bell, Check, Search, SlidersHorizontal } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Form, FormField, FormItem, FormLabel } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import { Switch } from '@/components/ui/switch'
import { useLocale } from '@/hooks/use-locale'
import { useResolvedTheme } from '@/hooks/use-theme'
import { BRAND_BASE, brandVars } from '../lib/brand'
import {
  type Appearance,
  appearanceSchema,
  BRAND_PRESETS,
  RADII,
} from '../schemas/system-config.schema'
import { ConfigSectionPage, useSectionForm } from './config-form'
import { SettingsSection } from './settings-section'

/** A small slice of the app drawn with the chosen brand (scoped CSS variables). */
function BrandPreview({ appearance }: { appearance: Appearance }) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const dark = useResolvedTheme() === 'dark'
  const style = brandVars(appearance, dark) as CSSProperties

  return (
    <div style={style} className="space-y-4" data-testid="brand-preview">
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 pb-3">
          <CardTitle className="text-base">{t('settings.appearance.sampleTitle')}</CardTitle>
          <Badge variant="brand">{t('settings.appearance.sampleBadge')}</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            readOnly
            tabIndex={-1}
            aria-hidden
            leading={<Search className="ms-3 size-4 text-muted-foreground" />}
            value={t('settings.appearance.sampleSearch')}
          />
          <div className="flex items-center justify-between rounded-lg border p-3 text-sm">
            <span>{t('settings.appearance.sampleToggle')}</span>
            <Switch checked tabIndex={-1} aria-hidden />
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">{t('settings.appearance.sampleTotal')}</span>
            <span className="num text-lg font-semibold text-primary">{currency(128.5)}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" tabIndex={-1} aria-hidden>
              <Check />
              {t('settings.appearance.samplePrimary')}
            </Button>
            <Button type="button" variant="outline" tabIndex={-1} aria-hidden>
              <Bell />
              {t('settings.appearance.sampleSecondary')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function AppearanceForm({ value }: { value: Appearance }) {
  const { t } = useTranslation()
  const { form, disabled, onSubmit, bar } = useSectionForm('appearance', appearanceSchema, value)
  const watched = useWatch({ control: form.control }) as Appearance
  const appearance = { ...value, ...watched }

  return (
    <Form {...form}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-8 pb-20" noValidate>
        <SettingsSection
          id="settings-brand-colour"
          title={t('settings.appearance.brandTitle')}
          description={t('settings.appearance.brandDescription')}
        >
          <FormField
            control={form.control}
            name="preset"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('settings.appearance.preset')}</FormLabel>
                <RadioGroup
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={disabled}
                  className="grid-cols-2 sm:grid-cols-3"
                  aria-label={t('settings.appearance.preset')}
                >
                  {BRAND_PRESETS.map((preset) => {
                    const [h, s, l] = BRAND_BASE[preset]
                    return (
                      <RadioCard
                        key={preset}
                        value={preset}
                        className="flex-row items-center gap-3"
                      >
                        <span
                          className="size-7 shrink-0 rounded-full ring-1 ring-black/10"
                          style={{ background: `hsl(${h} ${s}% ${l}%)` }}
                          aria-hidden
                        />
                        <span className="text-sm font-medium">
                          {t(`settings.appearance.presets.${preset}`)}
                        </span>
                      </RadioCard>
                    )
                  })}
                </RadioGroup>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="radius"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('settings.appearance.radius')}</FormLabel>
                <RadioGroup
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={disabled}
                  className="grid-cols-3"
                  aria-label={t('settings.appearance.radius')}
                >
                  {RADII.map((r) => (
                    <RadioCard key={r} value={r} className="items-center py-2.5 text-sm">
                      {t(`settings.appearance.radii.${r}`)}
                    </RadioCard>
                  ))}
                </RadioGroup>
              </FormItem>
            )}
          />
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <SlidersHorizontal className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {t('settings.appearance.personalNote')}{' '}
              <Link to="/settings/preferences" className="font-medium text-primary hover:underline">
                {t('settings.tabs.preferences')}
              </Link>
            </span>
          </p>
        </SettingsSection>

        <SettingsSection
          id="settings-brand-preview"
          title={t('settings.appearance.previewTitle')}
          description={t('settings.appearance.previewDescription')}
        >
          <BrandPreview appearance={appearance} />
        </SettingsSection>
        {bar}
      </form>
    </Form>
  )
}

export function AppearancePage() {
  return (
    <ConfigSectionPage section="appearance">
      {(value) => <AppearanceForm value={value} />}
    </ConfigSectionPage>
  )
}
