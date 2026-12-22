import { useCallback, useRef } from 'react'

/**
 * Tap vs. long-press (500 ms) on touch, pen and mouse — right-click counts as a long press.
 * Spread the returned handlers on the element; `onClick` only fires for short taps.
 */
export function useLongPress<T = void>({
  onLongPress,
  onClick,
  delay = 500,
}: {
  onLongPress: (arg: T) => void
  onClick?: (arg: T) => void
  delay?: number
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const fired = useRef(false)
  const start = useRef<{ x: number; y: number } | null>(null)

  const cancel = useCallback(() => {
    clearTimeout(timer.current)
    start.current = null
  }, [])

  return useCallback(
    (arg: T) => ({
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0) return
        fired.current = false
        start.current = { x: e.clientX, y: e.clientY }
        clearTimeout(timer.current)
        timer.current = setTimeout(() => {
          fired.current = true
          navigator.vibrate?.(15)
          onLongPress(arg)
        }, delay)
      },
      onPointerMove: (e: React.PointerEvent) => {
        // Scrolling the grid is not a long press
        if (
          start.current &&
          Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10
        )
          cancel()
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      onContextMenu: (e: React.MouseEvent) => {
        e.preventDefault()
        cancel()
        fired.current = true
        onLongPress(arg)
      },
      onClick: () => {
        if (fired.current) {
          fired.current = false
          return
        }
        onClick?.(arg)
      },
    }),
    [cancel, delay, onClick, onLongPress],
  )
}
