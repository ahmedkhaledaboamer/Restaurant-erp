import { useCallback, useState } from 'react'
import { storage } from '@/lib/storage'
import { DEFAULT_KDS_PREFS, type KdsPrefs } from '../schemas/kds.schema'

const KEY = 'kds.prefs'

/** KDS settings are per device (each kitchen screen keeps its own station, view and timers). */
export function loadKdsPrefs(): KdsPrefs {
  return { ...DEFAULT_KDS_PREFS, ...storage.get<Partial<KdsPrefs>>(KEY, {}) }
}

export function useKdsPrefs() {
  const [prefs, setPrefs] = useState(loadKdsPrefs)
  const update = useCallback((patch: Partial<KdsPrefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch }
      storage.set(KEY, next)
      return next
    })
  }, [])
  return [prefs, update] as const
}

/** Elapsed time as m:ss (or h:mm:ss) for the ticket timers. */
export function formatElapsed(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
