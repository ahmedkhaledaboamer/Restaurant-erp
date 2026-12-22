import type { Column } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronsUpDown, Filter } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { FilterContent } from './filter-content'
import { type FilterDef, type FilterValue, isFilterActive } from './types'

interface ColumnHeaderProps<TData> {
  column: Column<TData, unknown>
  title: string
  filter?: {
    def: FilterDef
    value: FilterValue | undefined
    onChange: (v: FilterValue | undefined) => void
  }
  sortCount: number
}

/** Sortable header (click = sort, Shift+click = add to multi-sort) with an optional per-column filter. */
export function ColumnHeader<TData>({
  column,
  title,
  filter,
  sortCount,
}: ColumnHeaderProps<TData>) {
  const { t } = useTranslation()
  const [filterOpen, setFilterOpen] = useState(false)
  const sorted = column.getIsSorted()
  const sortIndex = column.getSortIndex()
  const filterActive = filter ? isFilterActive(filter.value) : false

  const label = <span className="truncate">{title}</span>

  return (
    <div
      className={cn(
        'flex items-center gap-0.5',
        column.columnDef.meta?.align === 'end' && 'justify-end',
      )}
    >
      {column.getCanSort() ? (
        <SimpleTooltip label={t('table.sortHint')}>
          <button
            type="button"
            onClick={(e) => column.toggleSorting(undefined, e.shiftKey)}
            className={cn(
              '-ms-1.5 inline-flex h-7 items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
              sorted && 'text-foreground',
            )}
            aria-label={t('table.sortBy', { label: title })}
          >
            {label}
            {sorted === 'asc' ? (
              <ArrowUp className="size-3.5 text-primary" />
            ) : sorted === 'desc' ? (
              <ArrowDown className="size-3.5 text-primary" />
            ) : (
              <ChevronsUpDown className="size-3.5 opacity-40" />
            )}
            {sorted && sortCount > 1 && (
              <span className="grid size-4 place-items-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary">
                {sortIndex + 1}
              </span>
            )}
          </button>
        </SimpleTooltip>
      ) : (
        label
      )}
      {filter && (
        <Popover open={filterOpen} onOpenChange={setFilterOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                'grid size-6 place-items-center rounded-md transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                filterActive ? 'text-primary' : 'opacity-50 hover:opacity-100',
              )}
              aria-label={t('table.filterBy', { label: title })}
            >
              <Filter className={cn('size-3', filterActive && 'fill-current')} />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className={cn('p-0', filter.def.type === 'dateRange' ? 'w-auto' : 'w-60')}
          >
            <FilterContent
              def={filter.def}
              value={filter.value}
              onChange={filter.onChange}
              onDone={() => setFilterOpen(false)}
            />
          </PopoverContent>
        </Popover>
      )}
    </div>
  )
}
