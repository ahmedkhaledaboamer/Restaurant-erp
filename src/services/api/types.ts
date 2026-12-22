/** Generic list contract shared by every server-side table. */

export interface PageMeta {
  total: number
  page: number
  pageSize: number
  pageCount: number
}

export interface Paginated<T> {
  data: T[]
  meta: PageMeta
}

export interface SortSpec {
  id: string
  desc: boolean
}

export interface DateRangeValue {
  /** yyyy-MM-dd (Asia/Dubai) inclusive */
  from?: string
  to?: string
}

export interface NumberRangeValue {
  min?: number
  max?: number
}

export type FilterValue = string | string[] | DateRangeValue | NumberRangeValue

export interface ListQuery {
  page: number
  pageSize: number
  sort?: SortSpec[]
  q?: string
  filters?: Record<string, FilterValue | undefined>
}

export interface ApiErrorBody {
  code: string
  message: string
  fieldErrors?: Record<string, string>
  /** Extra machine-readable context, e.g. `{ itemIds: [...] }` for ITEM_UNAVAILABLE */
  details?: Record<string, unknown>
}
