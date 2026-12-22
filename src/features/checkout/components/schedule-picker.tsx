import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useLocale } from '@/hooks/use-locale'
import { dubaiMidnight, type DayHours, scheduleSlots } from '@/lib/opening-hours'
import { cn } from '@/lib/utils'

interface SchedulePickerProps {
  hours: DayHours[]
  now: Date
  value: string | null
  onChange: (iso: string | null) => void
  invalid?: boolean
  triggerId?: string
}

/** Day chips + a time list; only open-hour slots from 30 minutes ahead, 3 days out. */
export function SchedulePicker({
  hours,
  now,
  value,
  onChange,
  invalid,
  triggerId,
}: SchedulePickerProps) {
  const { t } = useTranslation()
  const { clock, weekday, date } = useLocale()
  const groups = useMemo(() => scheduleSlots(hours, now, { days: 3 }), [hours, now])
  const selectedDay =
    groups.find((g) => g.slots.some((s) => s.toISOString() === value))?.day.getTime() ??
    groups[0]?.day.getTime()
  const group = groups.find((g) => g.day.getTime() === selectedDay)
  const today = dubaiMidnight(now).getTime()

  if (!groups.length)
    return <p className="text-sm text-muted-foreground">{t('shop.schedule.none')}</p>

  const dayLabel = (day: Date) => {
    const offset = Math.round((day.getTime() - today) / 86_400_000)
    if (offset === 0) return t('shop.schedule.today')
    if (offset === 1) return t('shop.schedule.tomorrow')
    return weekday(day)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('shop.schedule.day')}>
        {groups.map((g) => {
          const on = g.day.getTime() === selectedDay
          return (
            <button
              key={g.day.toISOString()}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(g.slots[0]!.toISOString())}
              className={cn(
                'flex min-h-11 flex-col items-center justify-center rounded-xl border px-4 py-1 text-sm transition',
                on
                  ? 'border-primary bg-primary/5 font-semibold text-primary'
                  : 'border-input hover:bg-accent',
              )}
            >
              <span>{dayLabel(g.day)}</span>
              <span className="text-[11px] text-muted-foreground">{date(g.day)}</span>
            </button>
          )
        })}
      </div>
      <Select value={value ?? undefined} onValueChange={(v) => onChange(v)}>
        <SelectTrigger
          id={triggerId}
          className="h-12 rounded-xl text-base"
          aria-invalid={invalid || undefined}
          aria-label={t('shop.schedule.time')}
        >
          <SelectValue placeholder={t('shop.schedule.pickTime')} />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {group?.slots.map((slot) => (
            <SelectItem key={slot.toISOString()} value={slot.toISOString()} className="min-h-10">
              {clock(slot)} – {clock(new Date(slot.getTime() + 15 * 60_000))}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
