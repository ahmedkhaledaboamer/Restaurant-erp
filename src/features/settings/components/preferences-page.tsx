import { Check, Database, GraduationCap, Laptop, Moon, RotateCcw, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import {
  setAutoLockMinutes,
  setLanguage,
  setTableDensity,
  setTheme,
  type TableDensity,
  type ThemePreference,
} from '@/app/ui-slice'
import { restartTour } from '@/components/layout/tour-events'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { LiveServiceMockRow } from '@/features/orders/components/live-service'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { LANGUAGES, type LanguageCode } from '@/lib/i18n'
import type { MockConfig } from '@/mocks/config'
import { cn } from '@/lib/utils'
import { USE_MOCKS } from '@/services/api/config'
import { SettingsSection } from './settings-section'

const AUTO_LOCK_OPTIONS = [0, 1, 5, 10, 15, 30, 60]

/** Miniature app window drawn with the theme's own surfaces. */
function ThemePreview({ mode }: { mode: 'light' | 'dark' | 'system' }) {
  const pane = (dark: boolean) => (
    <div
      className={cn(
        'flex h-full flex-1 gap-1 p-1.5',
        dark ? 'bg-[hsl(250_22%_5%)]' : 'bg-[hsl(250_20%_98.6%)]',
      )}
    >
      <div className={cn('w-3 rounded-sm', dark ? 'bg-[hsl(250_22%_8%)]' : 'bg-white')} />
      <div className="flex flex-1 flex-col gap-1">
        <div className={cn('h-1.5 w-2/3 rounded-full', dark ? 'bg-white/25' : 'bg-black/15')} />
        <div
          className={cn('flex-1 rounded-sm', dark ? 'bg-[hsl(250_18%_9%)]' : 'bg-white shadow-sm')}
        >
          <div className="m-1 h-1.5 w-1/2 rounded-full bg-brand-gradient" />
        </div>
      </div>
    </div>
  )
  return (
    <div className="flex h-16 w-full overflow-hidden rounded-md border" aria-hidden>
      {mode === 'system' ? (
        <>
          {pane(false)}
          {pane(true)}
        </>
      ) : (
        pane(mode === 'dark')
      )}
    </div>
  )
}

function MockApiControls() {
  const { t } = useTranslation()
  const confirm = useConfirm()
  // Loaded lazily so the mock layer never ships in production bundles
  const [config, setConfig] = useState<MockConfig | null>(null)
  useEffect(() => {
    let alive = true
    void import('@/mocks/config').then((m) => alive && setConfig(m.getMockConfig()))
    return () => {
      alive = false
    }
  }, [])
  if (config === null) return null

  const update = async (next: MockConfig) => {
    setConfig(next)
    const m = await import('@/mocks/config')
    m.setMockConfig(next)
    toast.success(t('settings.mock.saved'))
  }

  const reset = async () => {
    const ok = await confirm({
      title: t('settings.mock.resetTitle'),
      description: t('settings.mock.resetDescription'),
      confirmLabel: t('settings.mock.reset'),
      destructive: true,
    })
    if (!ok) return
    const m = await import('@/mocks/config')
    m.resetMockDatabase()
    window.location.reload()
  }

  const latencyPresets = [
    { key: 'fast', min: 50, max: 150 },
    { key: 'normal', min: 300, max: 800 },
    { key: 'slow', min: 1200, max: 2500 },
  ]
  const latencyKey =
    latencyPresets.find((p) => p.min === config.minLatency && p.max === config.maxLatency)?.key ??
    'normal'

  return (
    <SettingsSection
      id="settings-mock"
      title={
        <span className="flex items-center gap-2">
          <Database className="size-4 text-muted-foreground" aria-hidden />
          {t('settings.mock.title')}
        </span>
      }
      description={t('settings.mock.description')}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="mock-latency">{t('settings.mock.latency')}</Label>
          <Select
            value={latencyKey}
            onValueChange={(key) => {
              const p = latencyPresets.find((x) => x.key === key)!
              void update({ ...config, minLatency: p.min, maxLatency: p.max })
            }}
          >
            <SelectTrigger id="mock-latency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {latencyPresets.map((p) => (
                <SelectItem key={p.key} value={p.key}>
                  {t(`settings.mock.latency_${p.key}`)}{' '}
                  <span className="num text-muted-foreground">
                    ({p.min}–{p.max} ms)
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="mock-errors">{t('settings.mock.errorRate')}</Label>
          <Select
            value={String(config.errorRate)}
            onValueChange={(v) => void update({ ...config, errorRate: Number(v) })}
          >
            <SelectTrigger id="mock-errors">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 0.05, 0.2, 0.5].map((rate) => (
                <SelectItem key={rate} value={String(rate)}>
                  <span className="num">{Math.round(rate * 100)}%</span>
                  {rate === 0.05 && (
                    <span className="ms-1 text-muted-foreground">
                      ({t('settings.mock.default')})
                    </span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <LiveServiceMockRow />
      <div className="flex flex-col gap-3 rounded-lg border border-destructive/25 bg-destructive/5 p-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">{t('settings.mock.resetHint')}</p>
        <Button
          variant="outline"
          className="shrink-0 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => void reset()}
        >
          <RotateCcw />
          {t('settings.mock.reset')}
        </Button>
      </div>
    </SettingsSection>
  )
}

export function PreferencesPage() {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const ui = useAppSelector((s) => s.ui)

  const themes: { value: ThemePreference; icon: typeof Sun }[] = [
    { value: 'light', icon: Sun },
    { value: 'dark', icon: Moon },
    { value: 'system', icon: Laptop },
  ]
  const densities: TableDensity[] = ['normal', 'compact']

  return (
    <div className="space-y-8">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Check className="size-4 text-success" aria-hidden />
        {t('settings.preferences.autoSaved')}
      </p>

      <SettingsSection
        id="pref-language"
        title={t('settings.preferences.language')}
        description={t('settings.preferences.languageDescription')}
      >
        <RadioGroup
          value={ui.language}
          onValueChange={(v) => dispatch(setLanguage(v as LanguageCode))}
          className="grid-cols-2"
          aria-label={t('settings.preferences.language')}
        >
          {LANGUAGES.map((lang) => (
            <RadioCard key={lang.code} value={lang.code} className="flex-row items-center gap-3">
              <span className="grid size-9 place-items-center rounded-lg bg-muted text-sm font-semibold">
                {lang.short}
              </span>
              <span>
                <span className="block text-sm font-medium" lang={lang.code}>
                  {lang.label}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t(`settings.preferences.dir_${lang.dir}`)}
                </span>
              </span>
            </RadioCard>
          ))}
        </RadioGroup>
      </SettingsSection>

      <SettingsSection
        id="pref-theme"
        title={t('settings.preferences.theme')}
        description={t('settings.preferences.themeDescription')}
      >
        <RadioGroup
          value={ui.theme}
          onValueChange={(v) => dispatch(setTheme(v as ThemePreference))}
          className="grid-cols-1 sm:grid-cols-3"
          aria-label={t('settings.preferences.theme')}
        >
          {themes.map(({ value, icon: Icon }) => (
            <RadioCard key={value} value={value}>
              <ThemePreview mode={value} />
              <span className="flex items-center gap-2 text-sm font-medium">
                <Icon className="size-4 text-muted-foreground" aria-hidden />
                {t(`theme.${value}`)}
              </span>
            </RadioCard>
          ))}
        </RadioGroup>
      </SettingsSection>

      <SettingsSection
        id="pref-security"
        title={t('settings.preferences.security')}
        description={t('settings.preferences.securityDescription')}
      >
        <div className="max-w-xs space-y-2">
          <Label htmlFor="auto-lock">{t('settings.preferences.autoLock')}</Label>
          <Select
            value={String(ui.autoLockMinutes)}
            onValueChange={(v) => dispatch(setAutoLockMinutes(Number(v)))}
          >
            <SelectTrigger id="auto-lock">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AUTO_LOCK_OPTIONS.map((m) => (
                <SelectItem key={m} value={String(m)}>
                  {m === 0
                    ? t('settings.preferences.autoLockOff')
                    : t('settings.preferences.autoLockMinutes', { count: m })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t('settings.preferences.autoLockHint')}</p>
        </div>
      </SettingsSection>

      <SettingsSection
        id="pref-tour"
        title={t('tour.prefTitle')}
        description={t('tour.prefDescription')}
      >
        <Button variant="outline" onClick={restartTour}>
          <GraduationCap />
          {t('tour.restart')}
        </Button>
      </SettingsSection>

      <SettingsSection
        id="pref-tables"
        title={t('settings.preferences.tables')}
        description={t('settings.preferences.tablesDescription')}
      >
        <RadioGroup
          value={ui.tableDensity}
          onValueChange={(v) => dispatch(setTableDensity(v as TableDensity))}
          className="grid-cols-2"
          aria-label={t('table.density')}
        >
          {densities.map((d) => (
            <RadioCard key={d} value={d}>
              <div
                className={cn(
                  'flex w-full flex-col rounded-md border bg-muted/40 p-2',
                  d === 'compact' ? 'gap-1' : 'gap-2',
                )}
                aria-hidden
              >
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-1.5 rounded-full bg-foreground/15"
                    style={{ width: `${90 - i * 15}%` }}
                  />
                ))}
              </div>
              <span className="text-sm font-medium">
                {t(d === 'compact' ? 'table.compact' : 'table.comfortable')}
              </span>
            </RadioCard>
          ))}
        </RadioGroup>
      </SettingsSection>

      {USE_MOCKS && <MockApiControls />}
    </div>
  )
}
