import { useEffect, useState } from 'react'
import { useAppSelector } from '@/app/hooks'

const query = '(prefers-color-scheme: dark)'

/** Resolves the "system" preference to light/dark and follows OS changes. */
export function useResolvedTheme(): 'light' | 'dark' {
  const theme = useAppSelector((s) => s.ui.theme)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(query).matches)

  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  if (theme === 'system') return systemDark ? 'dark' : 'light'
  return theme
}
