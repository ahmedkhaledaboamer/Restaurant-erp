/** Namespaced, exception-safe JSON storage helpers. */
const PREFIX = 'apex.'

type StorageKind = 'local' | 'session'

function getStore(kind: StorageKind): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

export const storage = {
  get<T>(key: string, fallback: T, kind: StorageKind = 'local'): T {
    const raw = getStore(kind)?.getItem(PREFIX + key)
    if (raw == null) return fallback
    try {
      return JSON.parse(raw) as T
    } catch {
      return fallback
    }
  },
  set<T>(key: string, value: T, kind: StorageKind = 'local') {
    try {
      getStore(kind)?.setItem(PREFIX + key, JSON.stringify(value))
    } catch {
      /* quota exceeded or private mode — ignore */
    }
  },
  /** Like `set`, but reports whether the write succeeded (false when the quota is full). */
  trySet<T>(key: string, value: T, kind: StorageKind = 'local'): boolean {
    try {
      getStore(kind)?.setItem(PREFIX + key, JSON.stringify(value))
      return true
    } catch {
      return false
    }
  },
  remove(key: string, kind: StorageKind = 'local') {
    getStore(kind)?.removeItem(PREFIX + key)
  },
}
