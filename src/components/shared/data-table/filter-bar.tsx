import { PlusCircle, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatDay, matchPreset } from './date-presets'
import { FilterContent } from './filter-content'
import {
  type DateRangeValue,
  type FilterDef,
  type FilterState,
  type FilterValue,
  isFilterActive,
  type NumberRangeValue,
} from './types'

export function useFilterSummary() {
  const { t } = useTranslation()
  return (def: FilterDef, value: FilterValue | undefined): string[] => {
    if (!isFilterActive(value)) return []
    const label = (v: string) => def.options?.find((o) => o.value === v)?.label ?? v
    if (typeof value === 'string') return [label(value)]
    if (Array.isArray(value)) return value.map(label)
    if (def.type === 'dateRange') {
      const v = value as DateRangeValue
      const preset = matchPreset(v)
      if (preset) return [t(`table.datePresets.${preset}`)]
      if (v.from && v.to && v.from === v.to) return [formatDay(v.from)]
      return [`${v.from ? formatDay(v.from) : '…'} – ${v.to ? formatDay(v.to) : '…'}`]
    }
    const v = value as NumberRangeValue
    const unit = def.unit ? ` ${def.unit}` : ''
    if (v.min != null && v.max != null)
      return [`${formatNumber(v.min)} – ${formatNumber(v.max)}${unit}`]
    if (v.min != null) return [`≥ ${formatNumber(v.min)}${unit}`]
    return [`≤ ${formatNumber(v.max!)}${unit}`]
  }
}

function FilterChip({
  def,
  value,
  onChange,
}: {
  def: FilterDef
  value: FilterValue | undefined
  onChange: (value: FilterValue | undefined) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const summary = useFilterSummary()(def, value)
  const active = summary.length > 0
  const Icon = def.icon

  return (
    <div className={cn('flex items-center', active && 'rounded-lg shadow-soft')}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={cn(
              'h-8 gap-1.5 border-dashed shadow-none',
              active &&
                'rounded-e-none border-solid border-primary/30 bg-primary/[0.04] shadow-none',
            )}
            aria-label={t('table.filterBy', { label: def.label })}
          >
            {active ? (
              Icon ? (
                <Icon className="text-primary" />
              ) : null
            ) : (
              <PlusCircle className="text-muted-foreground" />
            )}
            {def.label}
            {active && (
              <>
                <Separator orientation="vertical" className="mx-0.5 h-4" />
                {summary.length > 2 ? (
                  <Badge variant="brand" className="rounded px-1.5 font-normal">
                    {t('table.selectedCount', { count: summary.length })}
                  </Badge>
                ) : (
                  summary.map((s) => (
                    <Badge
                      key={s}
                      variant="brand"
                      className="max-w-[160px] truncate rounded px-1.5 font-normal"
                    >
                      {s}
                    </Badge>
                  ))
                )}
              </>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className={cn(
            'p-0',
            def.type === 'dateRange' ? 'w-auto' : def.type === 'numberRange' ? 'w-64' : 'w-60',
          )}
        >
          <FilterContent
            def={def}
            value={value}
            onChange={onChange}
            onDone={() => setOpen(false)}
          />
        </PopoverContent>
      </Popover>
      {active && (
        <Button
          variant="outline"
          size="sm"
          className="h-8 rounded-s-none border-s-0 border-primary/30 bg-primary/[0.04] px-2 shadow-none"
          onClick={() => onChange(undefined)}
          aria-label={t('table.removeFilter', { label: def.label })}
        >
          <X className="size-3.5" />
        </Button>
      )}
    </div>
  )
}

interface FilterBarProps {
  filters: FilterDef[]
  value: FilterState
  onChange: (next: FilterState) => void
}

/** Linear-style filter chips: dashed when empty, filled with value badges when active. */
export function FilterBar({ filters, value, onChange }: FilterBarProps) {
  const { t } = useTranslation()
  const anyActive = filters.some((f) => isFilterActive(value[f.id]))
  return (
    <div className="flex flex-wrap items-center gap-2">
      {filters.map((def) => (
        <FilterChip
          key={def.id}
          def={def}
          value={value[def.id]}
          onChange={(v) => onChange({ ...value, [def.id]: v })}
        />
      ))}
      {anyActive && (
        <Button
          variant="ghost"
          size="sm"
          className="h-8 px-2 text-muted-foreground"
          onClick={() => onChange({})}
        >
          <X />
          {t('table.clearAll')}
        </Button>
      )}
    </div>
  )
}
