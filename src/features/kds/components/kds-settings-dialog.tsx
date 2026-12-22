import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Stepper } from '@/features/orders/components/num-pad'
import { chime, unlockChime } from '@/features/orders/lib/chime'
import { cn } from '@/lib/utils'
import { DEFAULT_KDS_PREFS, type KdsPrefs } from '../schemas/kds.schema'

const COLUMN_OPTIONS = ['auto', 3, 4, 5] as const

/** Per-device KDS settings: timer thresholds, sound, theme and layout. */
export function KdsSettingsDialog({
  prefs,
  onChange,
  onClose,
}: {
  prefs: KdsPrefs
  onChange: (patch: Partial<KdsPrefs>) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const percent = Math.round(prefs.warnRatio * 100)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('kds.settings.title')}</DialogTitle>
          <DialogDescription>{t('kds.settings.description')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-6">
          <div className="space-y-2">
            <Label>{t('kds.settings.warn', { percent })}</Label>
            <Slider
              min={50}
              max={150}
              step={5}
              value={[percent]}
              onValueChange={([v]) => onChange({ warnRatio: (v ?? 100) / 100 })}
              thumbLabels={[t('kds.settings.warnLabel')]}
            />
            <p className="text-xs text-muted-foreground">{t('kds.settings.warnHint')}</p>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label>{t('kds.settings.late')}</Label>
              <p className="text-xs text-muted-foreground">{t('kds.settings.lateHint')}</p>
            </div>
            <Stepper
              value={prefs.lateMinutes}
              min={1}
              max={30}
              onChange={(lateMinutes) => onChange({ lateMinutes })}
              label={t('kds.settings.late')}
            />
          </div>
          <label className="flex min-h-12 items-center justify-between gap-4">
            <span className="text-sm font-medium">{t('kds.settings.sound')}</span>
            <span className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  unlockChime()
                  setTimeout(() => chime('ticket'), 50)
                }}
              >
                {t('kds.settings.test')}
              </Button>
              <Switch checked={prefs.sound} onCheckedChange={(sound) => onChange({ sound })} />
            </span>
          </label>
          <div className="space-y-2">
            <Label>{t('kds.settings.theme')}</Label>
            <div className="grid grid-cols-2 gap-2" role="radiogroup">
              {(['dark', 'light'] as const).map((theme) => (
                <button
                  key={theme}
                  type="button"
                  role="radio"
                  aria-checked={prefs.theme === theme}
                  onClick={() => onChange({ theme })}
                  className={cn(
                    'h-12 rounded-xl border text-sm font-semibold',
                    prefs.theme === theme
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'bg-background',
                  )}
                >
                  {t(`theme.${theme}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label>{t('kds.settings.columns')}</Label>
            <div className="grid grid-cols-4 gap-2" role="radiogroup">
              {COLUMN_OPTIONS.map((columns) => (
                <button
                  key={columns}
                  type="button"
                  role="radio"
                  aria-checked={prefs.columns === columns}
                  onClick={() => onChange({ columns })}
                  className={cn(
                    'h-12 rounded-xl border text-sm font-semibold',
                    prefs.columns === columns
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'bg-background',
                  )}
                >
                  {columns === 'auto' ? t('kds.settings.auto') : columns}
                </button>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            size="lg"
            onClick={() =>
              onChange({
                warnRatio: DEFAULT_KDS_PREFS.warnRatio,
                lateMinutes: DEFAULT_KDS_PREFS.lateMinutes,
                sound: DEFAULT_KDS_PREFS.sound,
                theme: DEFAULT_KDS_PREFS.theme,
                columns: DEFAULT_KDS_PREFS.columns,
              })
            }
          >
            {t('kds.settings.reset')}
          </Button>
          <Button size="lg" onClick={onClose}>
            {t('common.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
