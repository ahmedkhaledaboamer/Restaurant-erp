import { useCallback, useEffect, useState } from 'react'
import { storage } from '@/lib/storage'

const KEY = 'tableRequests'

/**
 * Remembers until when a table request ("call waiter", "request bill") is cooling down,
 * across reloads, and counts the remaining seconds.
 */
export function useRequestCooldown(id: string) {
  const [until, setUntil] = useState(() => storage.get<Record<string, number>>(KEY, {})[id] ?? 0)
  const [now, setNow] = useState(() => Date.now())
  const remaining = Math.max(0, Math.ceil((until - now) / 1000))

  useEffect(() => {
    if (until <= Date.now()) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [until])

  const start = useCallback(
    (seconds: number) => {
      const next = Date.now() + seconds * 1000
      const saved = storage.get<Record<string, number>>(KEY, {})
      // Drop expired entries while we are here
      const fresh = Object.fromEntries(Object.entries(saved).filter(([, t]) => t > Date.now()))
      storage.set(KEY, { ...fresh, [id]: next })
      setNow(Date.now())
      setUntil(next)
    },
    [id],
  )

  return { remaining, start }
}
