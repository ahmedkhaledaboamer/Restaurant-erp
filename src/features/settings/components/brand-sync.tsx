import { useLayoutEffect } from 'react'
import { usePublicConfig } from '../api/use-system-config'
import { brandCss } from '../lib/brand'
import type { Appearance } from '../schemas/system-config.schema'

const STORAGE_KEY = 'apex.brand'
const STYLE_ID = 'apex-brand'

function applyCss(css: string) {
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!css) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('style')
    el.id = STYLE_ID
    document.head.appendChild(el)
  }
  if (el.textContent !== css) el.textContent = css
}

/** Paint with the last known brand before the config arrives (no flash of the default colour). */
export function applyCachedBrand() {
  try {
    applyCss(localStorage.getItem(STORAGE_KEY) ?? '')
  } catch {
    // Storage unavailable (private mode): the default brand shows until the config loads
  }
}

/** Applies Settings → Appearance (brand colour, corner radius) to every screen, storefront included. */
export function BrandSync() {
  const appearance: Appearance | undefined = usePublicConfig().data?.appearance
  useLayoutEffect(() => {
    if (!appearance) return
    const css = brandCss(appearance)
    applyCss(css)
    try {
      if (css) localStorage.setItem(STORAGE_KEY, css)
      else localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
  }, [appearance])
  return null
}
