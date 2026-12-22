import type { Appearance, BrandPreset, Radius } from '../schemas/system-config.schema'

type Hsl = readonly [h: number, s: number, l: number]

/** The 600 shade of each preset (primary in light mode). Violet is the designed default. */
export const BRAND_BASE: Record<BrandPreset, Hsl> = {
  violet: [262, 83, 58],
  indigo: [243, 75, 59],
  ocean: [201, 96, 32],
  emerald: [163, 94, 24],
  rose: [347, 77, 50],
  copper: [17, 88, 40],
}

export const RADIUS_REM: Record<Radius, string> = { sm: '0.375rem', md: '0.625rem', lg: '0.875rem' }

export const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const
export type Shade = (typeof SHADES)[number]

const round = (n: number) => Math.round(n * 10) / 10
const hsl = ([h, s, l]: Hsl) => `${h} ${round(s)}% ${round(l)}%`

/** An 11-step ramp around the 600 shade: light tints keep the hue, dark shades scale lightness. */
export function brandRamp(base: Hsl): Record<Shade, string> {
  const [h, s, l] = base
  const tint = (lightness: number, sat = s) => hsl([h, Math.min(100, sat), lightness])
  return {
    50: tint(97),
    100: tint(94),
    200: tint(88),
    300: tint(80),
    400: tint(l + (80 - l) * 0.55),
    500: tint(l + (80 - l) * 0.2),
    600: hsl(base),
    700: tint(l * 0.85),
    800: tint(l * 0.72),
    900: tint(l * 0.6),
    950: tint(l * 0.4),
  }
}

/** White, or near-black when white text would read below 4.5:1 on this colour (WCAG luminance). */
export function foregroundOn(color: string): string {
  const [h = 0, s = 0, l = 0] = color.split(' ').map(parseFloat)
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const lum = 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4)
  return 1.05 / (lum + 0.05) >= 4.5 ? '0 0% 100%' : '250 24% 9%'
}

/** CSS custom properties for a brand (light mode); `dark` for the dark-mode primary. */
export function brandVars(appearance: Appearance, dark = false): Record<string, string> {
  const ramp = brandRamp(BRAND_BASE[appearance.preset])
  const vars: Record<string, string> = { '--radius': RADIUS_REM[appearance.radius] }
  for (const shade of SHADES) vars[`--brand-${shade}`] = ramp[shade]
  vars['--primary'] = dark ? ramp[500] : ramp[600]
  vars['--primary-foreground'] = foregroundOn(vars['--primary'])
  vars['--ring'] = dark ? ramp[400] : ramp[600]
  return vars
}

const block = (vars: Record<string, string>) =>
  Object.entries(vars)
    .map(([k, v]) => `${k}: ${v};`)
    .join(' ')

/**
 * The stylesheet that re-brands the app. Empty for the designed default (violet, medium radius),
 * so theme.css stays the single source of truth there.
 */
export function brandCss(appearance: Appearance): string {
  if (appearance.preset === 'violet' && appearance.radius === 'md') return ''
  const light = brandVars(appearance)
  const radius = light['--radius']
  if (appearance.preset === 'violet') return `html:root { --radius: ${radius}; }`
  const { '--primary': _p, '--ring': _r, '--primary-foreground': fg, ...ramp } = light
  const darkFg = foregroundOn(brandVars(appearance, true)['--primary'])
  return [
    `html:root { ${block(ramp)} --primary: var(--brand-600); --primary-foreground: ${fg}; --ring: var(--brand-600); --loop-via: var(--brand-600); }`,
    `html:root.dark { --primary: var(--brand-500); --primary-foreground: ${darkFg}; --primary-text: var(--brand-400); --ring: var(--brand-400); }`,
  ].join('\n')
}
