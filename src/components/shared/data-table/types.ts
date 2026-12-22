import type { RowData, SortingState } from '@tanstack/react-table'
import type { LucideIcon } from 'lucide-react'
import type { DateRangeValue, FilterValue, NumberRangeValue } from '@/services/api/types'

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Plain-text label used in menus, exports and per-column filter popovers */
    label?: string
    /** Value written to CSV / Excel (defaults to the accessor value) */
    exportValue?: (row: TData) => string | number | boolean | null | undefined
    headerClassName?: string
    cellClassName?: string
    align?: 'start' | 'end' | 'center'
    /** Links the column header to a FilterDef id (shows a per-column filter button) */
    filterId?: string
    /** Hide from the column visibility menu (selection/actions columns) */
    fixed?: boolean
  }
}

export type FilterType = 'select' | 'multiSelect' | 'status' | 'dateRange' | 'numberRange'

export interface FilterOption {
  value: string
  label: string
  icon?: LucideIcon
  /** Tailwind class for a colored dot (status filters) */
  dotClassName?: string
}

export interface FilterDef {
  id: string
  label: string
  type: FilterType
  icon?: LucideIcon
  options?: FilterOption[]
  /** numberRange unit label, e.g. "AED" */
  unit?: string
}

export type FilterState = Record<string, FilterValue | undefined>

export interface TableQueryState {
  page: number
  pageSize: number
  sorting: SortingState
  q: string
  filters: FilterState
}

export type { DateRangeValue, FilterValue, NumberRangeValue }

export const PAGE_SIZES = [10, 20, 50, 100] as const
export const DEFAULT_PAGE_SIZE = 20

export function isFilterActive(value: FilterValue | undefined): boolean {
  if (value == null) return false
  if (typeof value === 'string') return value !== ''
  if (Array.isArray(value)) return value.length > 0
  if ('from' in value || 'to' in value) {
    const v = value as DateRangeValue
    return Boolean(v.from || v.to)
  }
  const v = value as NumberRangeValue
  return v.min != null || v.max != null
}
