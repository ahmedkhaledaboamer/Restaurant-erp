import type { SortingState } from '@tanstack/react-table'
import { useCallback, useMemo } from 'react'
import type { ListQuery } from '@/services/api/types'
import {
  DEFAULT_PAGE_SIZE,
  type FilterDef,
  type FilterState,
  isFilterActive,
  PAGE_SIZES,
  type TableQueryState,
} from './types'

/**
 * Table state lives in the URL so every view is a shareable link:
 *
 *   /users?page=2&size=50&sort=name.asc,lastLoginAt.desc&q=sara
 *         &role=role_manager,role_cashier&status=active&lastLogin=2025-01-01~2025-01-31
 */
export type TableSearch = Record<string, string | number | undefined>

const RESERVED = ['page', 'size', 'sort', 'q']

/** Generic `validateSearch` for any route that hosts a DataTable. */
export function validateTableSearch(raw: Record<string, unknown>): TableSearch {
  const out: TableSearch = {}
  for (const [key, value] of Object.entries(raw)) {
    if (value == null || value === '') continue
    if (key === 'page' || key === 'size') {
      const n = Number(value)
      if (Number.isFinite(n) && n > 0) out[key] = Math.floor(n)
    } else if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      out[key] = String(value)
    }
  }
  return out
}

const RANGE_SEP = '~'

export function decodeTableSearch(
  search: TableSearch,
  filters: FilterDef[],
  defaultSort: SortingState = [],
): TableQueryState {
  const size = Number(search.size)
  const sorting: SortingState =
    search.sort === 'none'
      ? []
      : search.sort
        ? String(search.sort)
            .split(',')
            .filter(Boolean)
            .map((part) => {
              const [id, dir] = part.split('.')
              return { id: id ?? '', desc: dir === 'desc' }
            })
        : defaultSort

  const state: FilterState = {}
  for (const def of filters) {
    const raw = search[def.id]
    if (raw == null || raw === '') continue
    const value = String(raw)
    switch (def.type) {
      case 'select':
      case 'status':
        state[def.id] = value
        break
      case 'multiSelect':
        state[def.id] = value.split(',').filter(Boolean)
        break
      case 'dateRange': {
        const [from, to] = value.split(RANGE_SEP)
        state[def.id] = { from: from || undefined, to: to || undefined }
        break
      }
      case 'numberRange': {
        const [min, max] = value.split(RANGE_SEP)
        state[def.id] = {
          min: min ? Number(min) : undefined,
          max: max ? Number(max) : undefined,
        }
        break
      }
    }
  }

  return {
    page: Math.max(1, Number(search.page) || 1),
    pageSize: (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE,
    sorting,
    q: search.q ? String(search.q) : '',
    filters: state,
  }
}

export function encodeTableState(
  state: TableQueryState,
  filters: FilterDef[],
  base: TableSearch = {},
  defaultSort: SortingState = [],
): TableSearch {
  const out: TableSearch = {}
  // Keep unrelated params (e.g. a drawer id) untouched
  const managed = new Set([...RESERVED, ...filters.map((f) => f.id)])
  for (const [k, v] of Object.entries(base)) if (!managed.has(k)) out[k] = v

  if (state.page > 1) out.page = state.page
  if (state.pageSize !== DEFAULT_PAGE_SIZE) out.size = state.pageSize
  const sortString = state.sorting.map((s) => `${s.id}.${s.desc ? 'desc' : 'asc'}`).join(',')
  const defaultString = defaultSort.map((s) => `${s.id}.${s.desc ? 'desc' : 'asc'}`).join(',')
  if (sortString !== defaultString) out.sort = sortString || 'none'
  if (state.q.trim()) out.q = state.q.trim()

  for (const def of filters) {
    const value = state.filters[def.id]
    if (!isFilterActive(value)) continue
    if (typeof value === 'string') out[def.id] = value
    else if (Array.isArray(value)) out[def.id] = value.join(',')
    else if (def.type === 'dateRange' && value && 'from' in value)
      out[def.id] = `${value.from ?? ''}${RANGE_SEP}${value.to ?? ''}`
    else if (def.type === 'numberRange' && value && ('min' in value || 'max' in value))
      out[def.id] = `${value.min ?? ''}${RANGE_SEP}${value.max ?? ''}`
  }
  return out
}

/** TableQueryState → API ListQuery (server-side mode). */
export function toListQuery(state: TableQueryState): ListQuery {
  return {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sorting.filter((s) => s.id && s.id !== 'none'),
    q: state.q || undefined,
    filters: state.filters,
  }
}

interface UseTableUrlStateOptions {
  search: TableSearch
  onSearchChange: (next: TableSearch) => void
  filters: FilterDef[]
  defaultSort?: SortingState
}

/** Binds a DataTable to the current route's search params. */
export function useTableUrlState({
  search,
  onSearchChange,
  filters,
  defaultSort = [],
}: UseTableUrlStateOptions) {
  const sortKey = JSON.stringify(defaultSort)
  const state = useMemo(
    () => decodeTableSearch(search, filters, defaultSort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search, filters, sortKey],
  )
  const setState = useCallback(
    (next: TableQueryState) => onSearchChange(encodeTableState(next, filters, search, defaultSort)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onSearchChange, filters, search, sortKey],
  )
  return [state, setState] as const
}
