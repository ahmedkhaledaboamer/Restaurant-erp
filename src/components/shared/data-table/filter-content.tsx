import { Check } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import { DATE_PRESETS, matchPreset, parseDay, presetRange, toDay } from './date-presets'
import type { DateRangeValue, FilterDef, FilterValue, NumberRangeValue } from './types'

interface FilterContentProps {
  def: FilterDef
  value: FilterValue | undefined
  onChange: (value: FilterValue | undefined) => void
  onDone?: () => void
}

/** The body of a filter popover — shared by the FilterBar chips and per-column header filters. */
export function FilterContent({ def, value, onChange, onDone }: FilterContentProps) {
  switch (def.type) {
    case 'select':
    case 'status':
      return (
        <SingleSelect
          def={def}
          value={value as string | undefined}
          onChange={onChange}
          onDone={onDone}
        />
      )
    case 'multiSelect':
      return (
        <MultiSelect def={def} value={(value as string[] | undefined) ?? []} onChange={onChange} />
      )
    case 'dateRange':
      return (
        <DateRange
          value={value as DateRangeValue | undefined}
          onChange={onChange}
          onDone={onDone}
        />
      )
    case 'numberRange':
      return (
        <NumberRange
          def={def}
          value={value as NumberRangeValue | undefined}
          onChange={onChange}
          onDone={onDone}
        />
      )
  }
}

function OptionLabel({ option }: { option: NonNullable<FilterDef['options']>[number] }) {
  const Icon = option.icon
  return (
    <>
      {option.dotClassName && <span className={cn('size-2 rounded-full', option.dotClassName)} />}
      {Icon && <Icon className="text-muted-foreground" />}
      <span className="truncate">{option.label}</span>
    </>
  )
}

function SingleSelect({
  def,
  value,
  onChange,
  onDone,
}: {
  def: FilterDef
  value: string | undefined
  onChange: (v: string | undefined) => void
  onDone?: () => void
}) {
  const { t } = useTranslation()
  const options = def.options ?? []
  return (
    <Command>
      {options.length > 7 && (
        <CommandInput placeholder={t('table.filterSearch', { label: def.label })} />
      )}
      <CommandList>
        <CommandEmpty>{t('table.noOptions')}</CommandEmpty>
        <CommandGroup>
          {options.map((option) => {
            const selected = value === option.value
            return (
              <CommandItem
                key={option.value}
                value={`${option.label} ${option.value}`}
                onSelect={() => {
                  onChange(selected ? undefined : option.value)
                  onDone?.()
                }}
              >
                <OptionLabel option={option} />
                <Check className={cn('ms-auto text-primary', !selected && 'invisible')} />
              </CommandItem>
            )
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  )
}

function MultiSelect({
  def,
  value,
  onChange,
}: {
  def: FilterDef
  value: string[]
  onChange: (v: string[] | undefined) => void
}) {
  const { t } = useTranslation()
  const options = def.options ?? []
  const toggle = (v: string) => {
    const next = value.includes(v) ? value.filter((x) => x !== v) : [...value, v]
    onChange(next.length ? next : undefined)
  }
  return (
    <Command>
      {options.length > 7 && (
        <CommandInput placeholder={t('table.filterSearch', { label: def.label })} />
      )}
      <CommandList>
        <CommandEmpty>{t('table.noOptions')}</CommandEmpty>
        <CommandGroup>
          {options.map((option) => (
            <CommandItem
              key={option.value}
              value={`${option.label} ${option.value}`}
              onSelect={() => toggle(option.value)}
            >
              <Checkbox
                checked={value.includes(option.value)}
                tabIndex={-1}
                className="pointer-events-none"
              />
              <OptionLabel option={option} />
            </CommandItem>
          ))}
        </CommandGroup>
        {value.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup>
              <CommandItem
                onSelect={() => onChange(undefined)}
                className="justify-center text-muted-foreground"
              >
                {t('table.clearFilter')}
              </CommandItem>
            </CommandGroup>
          </>
        )}
      </CommandList>
    </Command>
  )
}

function DateRange({
  value,
  onChange,
  onDone,
}: {
  value: DateRangeValue | undefined
  onChange: (v: DateRangeValue | undefined) => void
  onDone?: () => void
}) {
  const { t } = useTranslation()
  const wide = useMediaQuery('(min-width: 768px)')
  const active = matchPreset(value)
  const selected = { from: parseDay(value?.from), to: parseDay(value?.to) }

  return (
    <div className="flex flex-col sm:flex-row">
      <div className="flex flex-row flex-wrap gap-1 border-b p-2 sm:w-40 sm:flex-col sm:border-b-0 sm:border-e">
        {DATE_PRESETS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              onChange(presetRange(key))
              onDone?.()
            }}
            className={cn(
              'flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-start text-sm transition-colors hover:bg-accent',
              active === key && 'font-semibold text-foreground',
            )}
          >
            {t(`table.datePresets.${key}`)}
            {active === key && <Check className="size-4 text-primary" strokeWidth={3} />}
          </button>
        ))}
        {value && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="mt-auto rounded-md px-2.5 py-1.5 text-start text-sm text-muted-foreground hover:bg-accent"
          >
            {t('table.clearFilter')}
          </button>
        )}
      </div>
      <Calendar
        mode="range"
        numberOfMonths={wide ? 2 : 1}
        selected={selected.from ? selected : undefined}
        defaultMonth={selected.from}
        onSelect={(range) => {
          if (!range?.from) return onChange(undefined)
          onChange({ from: toDay(range.from), to: toDay(range.to ?? range.from) })
        }}
        disabled={{ after: new Date() }}
      />
    </div>
  )
}

function NumberRange({
  def,
  value,
  onChange,
  onDone,
}: {
  def: FilterDef
  value: NumberRangeValue | undefined
  onChange: (v: NumberRangeValue | undefined) => void
  onDone?: () => void
}) {
  const { t } = useTranslation()
  const [min, setMin] = useState(value?.min?.toString() ?? '')
  const [max, setMax] = useState(value?.max?.toString() ?? '')
  const apply = () => {
    const next = {
      min: min === '' ? undefined : Number(min),
      max: max === '' ? undefined : Number(max),
    }
    onChange(next.min == null && next.max == null ? undefined : next)
    onDone?.()
  }
  return (
    <form
      className="space-y-3 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        apply()
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">{t('table.min')}</Label>
          <Input
            type="number"
            inputMode="decimal"
            value={min}
            onChange={(e) => setMin(e.target.value)}
            placeholder={def.unit}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">{t('table.max')}</Label>
          <Input
            type="number"
            inputMode="decimal"
            value={max}
            onChange={(e) => setMax(e.target.value)}
            placeholder={def.unit}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setMin('')
            setMax('')
            onChange(undefined)
          }}
        >
          {t('table.clearFilter')}
        </Button>
        <Button type="submit" size="sm">
          {t('common.apply')}
        </Button>
      </div>
    </form>
  )
}
