import { useCallback, useEffect, useRef, useState } from 'react'

export const sectionDomId = (id: string) => `menu-section-${id}`

/**
 * Tracks which menu section is under the sticky header while scrolling, and scrolls to a
 * section on demand. While a jump is animating, the spy is paused so tabs don't flicker.
 */
export function useScrollSpy(ids: string[], offset: number) {
  const [active, setActive] = useState<string | undefined>(ids[0])
  const pausedUntil = useRef(0)
  const key = ids.join('|')

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      if (Date.now() < pausedUntil.current) return
      let current: string | undefined = ids[0]
      for (const id of ids) {
        const el = document.getElementById(sectionDomId(id))
        if (el && el.getBoundingClientRect().top - offset <= 8) current = id
      }
      // At the very bottom, the last section is the active one even if it is short
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4)
        current = ids.at(-1)
      setActive(current)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `ids`
  }, [key, offset])

  const jumpTo = useCallback(
    (id: string) => {
      const el = document.getElementById(sectionDomId(id))
      if (!el) return
      setActive(id)
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      pausedUntil.current = Date.now() + (reduce ? 50 : 900)
      window.scrollTo({
        top: el.getBoundingClientRect().top + window.scrollY - offset,
        behavior: reduce ? 'auto' : 'smooth',
      })
      // Move keyboard focus to the section heading for screen reader users
      el.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    },
    [offset],
  )

  return { active, jumpTo }
}
