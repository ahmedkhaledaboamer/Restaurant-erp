import { describe, expect, it } from 'vitest'
import { BRAND_BASE, brandCss, brandRamp, brandVars, foregroundOn, SHADES } from './brand'

const lightness = (value: string) => Number(/ ([\d.]+)%$/.exec(value)?.[1])

describe('brand ramp', () => {
  it('keeps the 600 shade and gets darker step by step', () => {
    const ramp = brandRamp(BRAND_BASE.emerald)
    expect(ramp[600]).toBe('163 94% 24%')
    const ls = SHADES.map((s) => lightness(ramp[s]))
    for (let i = 1; i < ls.length; i++) expect(ls[i]).toBeLessThan(ls[i - 1]!)
  })

  it('uses the 500 shade for the dark-mode primary', () => {
    const ramp = brandRamp(BRAND_BASE.rose)
    expect(brandVars({ preset: 'rose', radius: 'md' }, true)['--primary']).toBe(ramp[500])
    expect(brandVars({ preset: 'rose', radius: 'lg' })['--radius']).toBe('0.875rem')
  })

  it('adds no stylesheet for the designed default', () => {
    expect(brandCss({ preset: 'violet', radius: 'md' })).toBe('')
    expect(brandCss({ preset: 'violet', radius: 'sm' })).toBe('html:root { --radius: 0.375rem; }')
    const css = brandCss({ preset: 'ocean', radius: 'md' })
    expect(css).toContain('--brand-600: 201 96% 32%;')
    expect(css).toContain('html:root.dark { --primary: var(--brand-500);')
  })

  it('picks white or dark text for the primary by contrast', () => {
    expect(foregroundOn(brandVars({ preset: 'violet', radius: 'md' }, true)['--primary']!)).toBe(
      '0 0% 100%',
    )
    expect(foregroundOn(brandVars({ preset: 'emerald', radius: 'md' })['--primary']!)).toBe(
      '0 0% 100%',
    )
    expect(foregroundOn(brandVars({ preset: 'emerald', radius: 'md' }, true)['--primary']!)).toBe(
      '250 24% 9%',
    )
  })
})
