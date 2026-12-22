import type { ColumnOrderState, VisibilityState } from '@tanstack/react-table'
import { useCallback, useEffect, useState } from 'react'
import { storage } from '@/lib/storage'
import type { TableQueryState } from './types'

export interface TablePrefs {
  columnVisibility: VisibilityState
  columnOrder: ColumnOrderState
}

export interface SavedView extends TablePrefs {
  id: string
  name: string
  state: TableQueryState
  createdAt: string
}

const prefsKey = (tableId: string) => `table.${tableId}.prefs`
const viewsKey = (tableId: string) => `table.${tableId}.views`

/** Column visibility + order, persisted per table in localStorage. */
export function useTablePrefs(tableId: string, defaults?: Partial<TablePrefs>) {
  const [prefs, setPrefs] = useState<TablePrefs>(() => ({
    columnVisibility: {},
    columnOrder: [],
    ...defaults,
    ...storage.get<Partial<TablePrefs>>(prefsKey(tableId), {}),
  }))

  useEffect(() => {
    storage.set(prefsKey(tableId), prefs)
  }, [tableId, prefs])

  const reset = useCallback(
    () => setPrefs({ columnVisibility: {}, columnOrder: [], ...defaults }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  return { prefs, setPrefs, reset }
}

/** Named saved views (filters + sort + columns) per table. */
export function useSavedViews(tableId: string) {
  const [views, setViews] = useState<SavedView[]>(() => storage.get(viewsKey(tableId), []))

  useEffect(() => {
    storage.set(viewsKey(tableId), views)
  }, [tableId, views])

  const save = useCallback((view: Omit<SavedView, 'id' | 'createdAt'>) => {
    const created: SavedView = {
      ...view,
      id: Math.random().toString(36).slice(2, 10),
      createdAt: new Date().toISOString(),
    }
    setViews((v) => [...v, created])
    return created
  }, [])

  const remove = useCallback((id: string) => setViews((v) => v.filter((x) => x.id !== id)), [])

  return { views, save, remove }
}
