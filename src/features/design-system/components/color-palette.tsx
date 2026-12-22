import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useResolvedTheme } from '@/hooks/use-theme'
import { cn } from '@/lib/utils'

/** "262 83% 58%" → "#7C3BED" */
function hslChannelsToHex(value: string): string {
  const [h, s, l] = value.trim().replace(/%/g, '').split(/\s+/).map(Number)
  if ([h, s, l].some((n) => n === undefined || Number.isNaN(n))) return ''
  const sat = s! / 100
  const lig = l! / 100
  const k = (n: number) => (n + h! / 30) % 12
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return `#${[f(0), f(8), f(4)]
    .map((x) =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`.toUpperCase()
}

/** Reads the resolved hex of CSS variables, re-reading when the theme changes. */
function useTokenHex(tokens: string[]) {
  const theme = useResolvedTheme()
  const [hex, setHex] = useState<Record<string, string>>({})
  const key = tokens.join('|')
  useEffect(() => {
    // Wait a frame so the `.dark` class has been applied
    const id = requestAnimationFrame(() => {
      const style = getComputedStyle(document.documentElement)
      setHex(
        Object.fromEntries(
          key.split('|').map((t) => [t, hslChannelsToHex(style.getPropertyValue(`--${t}`))]),
        ),
      )
    })
    return () => cancelAnimationFrame(id)
  }, [key, theme])
  return hex
}

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null)
  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(text)
      setTimeout(() => setCopied(null), 1200)
    })
  }
  return { copied, copy }
}

/** A full 50–950 ramp in one row. */
export function ColorRamp({ name, label }: { name: 'brand' | 'gold'; label: string }) {
  const { t } = useTranslation()
  const steps = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']
  const tokens = steps.map((s) => `${name}-${s}`)
  const hex = useTokenHex(tokens)
  const { copied, copy } = useCopy()

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11" dir="ltr">
        {tokens.map((token, i) => (
          <button
            key={token}
            type="button"
            onClick={() => copy(`hsl(var(--${token}))`)}
            className="group text-start focus-visible:outline-none"
          >
            <span className="sr-only">{t('design.copyToken', { token: `--${token}` })}</span>
            <span
              className="relative grid h-14 place-items-center rounded-lg ring-1 ring-inset ring-black/5 transition-transform group-hover:-translate-y-0.5 group-focus-visible:ring-2 group-focus-visible:ring-ring dark:ring-white/10"
              style={{ backgroundColor: `hsl(var(--${token}))` }}
            >
              {copied === `hsl(var(--${token}))` && (
                <Check
                  className={cn('size-4', i < 5 ? 'text-black/70' : 'text-white')}
                  aria-hidden
                />
              )}
            </span>
            <span className="mt-1 block text-[11px] font-medium">{steps[i]}</span>
            <span className="block font-mono text-[10px] text-muted-foreground">{hex[token]}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export interface TokenSwatch {
  token: string
  label: string
  /** Token for the text drawn on the swatch (e.g. primary-foreground) */
  on?: string
  usage?: string
}

/** Semantic tokens as labelled cards (name, usage, live hex). */
export function TokenGrid({
  swatches,
  className,
}: {
  swatches: TokenSwatch[]
  className?: string
}) {
  const { t } = useTranslation()
  const hex = useTokenHex(swatches.map((s) => s.token))
  const { copied, copy } = useCopy()

  return (
    <div className={cn('grid gap-3 sm:grid-cols-2 lg:grid-cols-4', className)}>
      {swatches.map((s) => {
        const value = `hsl(var(--${s.token}))`
        return (
          <button
            key={s.token}
            type="button"
            onClick={() => copy(value)}
            className="group overflow-hidden rounded-xl border bg-card text-start shadow-soft transition-shadow hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <span className="sr-only">{t('design.copyToken', { token: `--${s.token}` })}</span>
            <span
              className="flex h-16 items-end justify-between border-b p-2.5 text-xs font-medium"
              style={{ backgroundColor: value, color: s.on ? `hsl(var(--${s.on}))` : undefined }}
            >
              {s.on ? 'Aa' : ''}
              {copied === value ? (
                <Check className="size-4" aria-hidden />
              ) : (
                <Copy
                  className="size-3.5 opacity-0 transition-opacity group-hover:opacity-70"
                  aria-hidden
                />
              )}
            </span>
            <span className="block space-y-0.5 p-3">
              <span className="block text-sm font-medium">{s.label}</span>
              <span className="block font-mono text-[11px] text-muted-foreground" dir="ltr">
                --{s.token} · {hex[s.token]}
              </span>
              {s.usage && <span className="block text-xs text-muted-foreground">{s.usage}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}
