import { useEffect, useRef } from 'react'

const EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const

/** Calls `onIdle` after `minutes` without user activity. `minutes <= 0` disables it. */
export function useIdle(minutes: number, onIdle: () => void, enabled = true) {
  const callback = useRef(onIdle)
  callback.current = onIdle

  useEffect(() => {
    if (!enabled || minutes <= 0) return
    let timer: ReturnType<typeof setTimeout>
    let last = 0
    const reset = () => {
      const now = Date.now()
      if (now - last < 1000) return // throttle
      last = now
      clearTimeout(timer)
      timer = setTimeout(() => callback.current(), minutes * 60_000)
    }
    reset()
    EVENTS.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    return () => {
      clearTimeout(timer)
      EVENTS.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [minutes, enabled])
}
