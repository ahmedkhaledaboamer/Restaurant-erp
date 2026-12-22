import { CopyCheck, Moon } from 'lucide-react'
import { type Control, useFieldArray, useWatch, type UseFormSetValue } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import type { RestaurantProfileInput } from '../schemas/settings.schema'

/** Weekly opening hours: open/closed per day, open & close times, "copy to all days". */
export function OpeningHoursEditor({
  control,
  setValue,
  disabled,
}: {
  control: Control<RestaurantProfileInput>
  setValue: UseFormSetValue<RestaurantProfileInput>
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const { fields } = useFieldArray({ control, name: 'openingHours' })
  const hours = useWatch({ control, name: 'openingHours' })

  const copyToAll = (index: number) => {
    const source = hours[index]
    if (!source) return
    hours.forEach((_, i) => {
      if (i === index) return
      setValue(`openingHours.${i}.isOpen`, source.isOpen, { shouldDirty: true })
      setValue(`openingHours.${i}.open`, source.open, { shouldDirty: true })
      setValue(`openingHours.${i}.close`, source.close, { shouldDirty: true })
    })
  }

  return (
    <div className="divide-y rounded-lg border">
      {fields.map((field, index) => {
        const day = hours[index]
        const isOpen = day?.isOpen ?? false
        const overnight = isOpen && day && day.close <= day.open
        return (
          <div
            key={field.id}
            className={cn(
              'flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5',
              !isOpen && 'bg-muted/30',
            )}
          >
            <FormField
              control={control}
              name={`openingHours.${index}.isOpen`}
              render={({ field: f }) => (
                <FormItem className="flex w-36 shrink-0 flex-row items-center gap-3 space-y-0">
                  <FormControl>
                    <Switch
                      checked={f.value}
                      onCheckedChange={f.onChange}
                      disabled={disabled}
                      aria-label={t(`settings.days.${field.day}`)}
                    />
                  </FormControl>
                  <span className={cn('text-sm font-medium', !isOpen && 'text-muted-foreground')}>
                    {t(`settings.days.${field.day}`)}
                  </span>
                </FormItem>
              )}
            />

            {isOpen ? (
              <div className="flex flex-1 flex-wrap items-center gap-2" dir="ltr">
                {(['open', 'close'] as const).map((key, i) => (
                  <div key={key} className="contents">
                    {i === 1 && <span className="text-muted-foreground">–</span>}
                    <FormField
                      control={control}
                      name={`openingHours.${index}.${key}`}
                      render={({ field: f }) => (
                        <FormItem className="space-y-0">
                          <FormControl>
                            <Input
                              type="time"
                              className="num h-8 w-[7.5rem]"
                              disabled={disabled}
                              aria-label={`${t(`settings.days.${field.day}`)} · ${t(`settings.hours.${key}`)}`}
                              {...f}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                ))}
                {overnight && (
                  <span
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                    dir="auto"
                  >
                    <Moon className="size-3.5" aria-hidden />
                    {t('settings.hours.nextDay')}
                  </span>
                )}
              </div>
            ) : (
              <span className="flex-1 text-sm text-muted-foreground">
                {t('settings.hours.closed')}
              </span>
            )}

            {!disabled && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ms-auto text-muted-foreground"
                aria-label={t('settings.hours.copyToAll')}
                title={t('settings.hours.copyToAll')}
                onClick={() => copyToAll(index)}
              >
                <CopyCheck />
                <span className="hidden md:inline lg:hidden 2xl:inline">
                  {t('settings.hours.copyToAll')}
                </span>
              </Button>
            )}
          </div>
        )
      })}
    </div>
  )
}
