import { useCallback, useSyncExternalStore } from 'react'
import { storage } from '@/lib/storage'

/** Quick keys: favourite items, saved on this device (each till keeps its own). */
const KEY = 'pos.favorites'
let favorites = storage.get<string[] | null>(KEY, null)
const listeners = new Set<() => void>()

function save(next: string[]) {
  favorites = next
  storage.set(KEY, next)
  listeners.forEach((l) => l())
}

export function useFavorites(defaults: string[]) {
  const saved = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => favorites,
  )
  const list = saved ?? defaults
  const toggle = useCallback(
    (itemId: string) =>
      save(list.includes(itemId) ? list.filter((id) => id !== itemId) : [...list, itemId]),
    [list],
  )
  return { favorites: list, toggle, isFavorite: (id: string) => list.includes(id) }
}
