import { CalendarClock, Save } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  reportPrefs,
  type ReportSchedule,
  type ReportViewParams,
  SCHEDULE_CHANNELS,
  SCHEDULE_FORMATS,
  SCHEDULE_FREQUENCIES,
} from '../lib/report-store'

/* ─── Save as a custom view ─────────────────────────────────────────────── */

export function SaveViewDialog({
  open,
  onOpenChange,
  reportId,
  reportTitle,
  params,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  reportId: string
  reportTitle: string
  params: ReportViewParams
}) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed.length < 2) return setError(t('validation.minChars2'))
    reportPrefs.saveView({ reportId, name: trimmed, params })
    toast.success(t('rep.views.saved', { name: trimmed }))
    setName('')
    setError(null)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{t('rep.views.saveTitle')}</DialogTitle>
            <DialogDescription>
              {t('rep.views.saveHint', { report: reportTitle })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            <Label htmlFor="rep-view-name">{t('rep.views.name')}</Label>
            <Input
              id="rep-view-name"
              value={name}
              maxLength={60}
              autoFocus
              placeholder={t('rep.views.namePlaceholder')}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'rep-view-name-error' : undefined}
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
            />
            {error && (
              <p id="rep-view-name-error" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">
              <Save className="size-4" aria-hidden />
              {t('rep.views.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ─── Schedule (demo: stored locally, nothing is sent) ──────────────────── */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[0-9 ]{8,16}$/

export function ScheduleDialog({
  open,
  onOpenChange,
  reportId,
  reportTitle,
  params,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  reportId: string
  reportTitle: string
  params: ReportViewParams
}) {
  const { t } = useTranslation()
  const [frequency, setFrequency] = useState<ReportSchedule['frequency']>('weekly')
  const [day, setDay] = useState(0)
  const [time, setTime] = useState('08:00')
  const [format, setFormat] = useState<ReportSchedule['format']>('pdf')
  const [channel, setChannel] = useState<ReportSchedule['channel']>('email')
  const [recipients, setRecipients] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const list = recipients
      .split(/[,;\n]/)
      .map((r) => r.trim())
      .filter(Boolean)
    const valid = channel === 'email' ? EMAIL : PHONE
    if (!list.length) return setError(t('validation.required'))
    if (list.some((r) => !valid.test(r)))
      return setError(t(channel === 'email' ? 'rep.schedule.badEmail' : 'rep.schedule.badPhone'))
    reportPrefs.saveSchedule({
      reportId,
      frequency,
      day,
      time,
      format,
      channel,
      recipients: list,
      params,
    })
    toast.success(t('rep.schedule.saved'), { description: t('rep.schedule.demoNote') })
    setRecipients('')
    setError(null)
    onOpenChange(false)
  }

  const weekdays = Array.from({ length: 7 }, (_, i) => i)
  const monthDays = Array.from({ length: 28 }, (_, i) => i + 1)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{t('rep.schedule.title')}</DialogTitle>
            <DialogDescription>{t('rep.schedule.hint', { report: reportTitle })}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rep-sch-frequency">{t('rep.schedule.frequency')}</Label>
              <Select
                value={frequency}
                onValueChange={(v) => {
                  setFrequency(v as ReportSchedule['frequency'])
                  setDay(v === 'monthly' ? 1 : 0)
                }}
              >
                <SelectTrigger id="rep-sch-frequency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCHEDULE_FREQUENCIES.map((f) => (
                    <SelectItem key={f} value={f}>
                      {t(`rep.schedule.frequencies.${f}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {frequency !== 'daily' && (
              <div className="space-y-2">
                <Label htmlFor="rep-sch-day">{t('rep.schedule.day')}</Label>
                <Select value={String(day)} onValueChange={(v) => setDay(Number(v))}>
                  <SelectTrigger id="rep-sch-day">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(frequency === 'weekly' ? weekdays : monthDays).map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        {frequency === 'weekly'
                          ? t(`rep.weekdays.${d}`)
                          : t('rep.schedule.dayOfMonth', { day: d })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="rep-sch-time">{t('rep.schedule.time')}</Label>
              <Input
                id="rep-sch-time"
                type="time"
                className="num"
                value={time}
                onChange={(e) => e.target.value && setTime(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rep-sch-format">{t('rep.schedule.format')}</Label>
              <Select
                value={format}
                onValueChange={(v) => setFormat(v as ReportSchedule['format'])}
              >
                <SelectTrigger id="rep-sch-format">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCHEDULE_FORMATS.map((f) => (
                    <SelectItem key={f} value={f}>
                      {t(`rep.schedule.formats.${f}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="rep-sch-channel">{t('rep.schedule.channel')}</Label>
              <Select
                value={channel}
                onValueChange={(v) => {
                  setChannel(v as ReportSchedule['channel'])
                  setError(null)
                }}
              >
                <SelectTrigger id="rep-sch-channel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCHEDULE_CHANNELS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {t(`rep.schedule.channels.${c}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="rep-sch-recipients">{t('rep.schedule.recipients')}</Label>
              <Input
                id="rep-sch-recipients"
                dir="ltr"
                value={recipients}
                placeholder={
                  channel === 'email'
                    ? 'owner@example.com, finance@example.com'
                    : '+971 50 123 4567'
                }
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'rep-sch-error' : 'rep-sch-recipients-hint'}
                onChange={(e) => {
                  setRecipients(e.target.value)
                  setError(null)
                }}
              />
              {error ? (
                <p id="rep-sch-error" className="text-sm text-destructive">
                  {error}
                </p>
              ) : (
                <p id="rep-sch-recipients-hint" className="text-xs text-muted-foreground">
                  {t('rep.schedule.recipientsHint')}
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">
              <CalendarClock className="size-4" aria-hidden />
              {t('rep.schedule.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
