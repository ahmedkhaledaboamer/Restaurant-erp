import { ArrowUpRight, ChefHat, MapPin, ShieldCheck, Store } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LogoLockup } from '@/components/shared/logo'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'

const PHOTO = `${import.meta.env.BASE_URL}media/auth/restaurant`
/** 1×1 transparent GIF: small screens hide the panel, so they never download the photo. */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

/** Photo side of the split login layout (decorative, large screens only). */
export function AuthBrandPanel() {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const [loaded, setLoaded] = useState(false)
  // A cached photo can finish before React attaches onLoad, so check `complete` on mount too.
  const photoRef = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 1) setLoaded(true)
  }, [])

  const features = [
    { icon: Store, text: t('auth.brand.feature1') },
    { icon: ChefHat, text: t('auth.brand.feature2') },
    { icon: ShieldCheck, text: t('auth.brand.feature3') },
  ]

  return (
    <aside className="relative hidden py-3 pe-3 lg:block">
      <div className="relative h-full overflow-hidden rounded-[28px] bg-[hsl(250_22%_5%)] text-white shadow-elevated">
        <picture>
          <source
            media="(min-width: 1024px)"
            type="image/webp"
            srcSet={`${PHOTO}-800.webp 800w, ${PHOTO}-1400.webp 1400w`}
            sizes="52vw"
          />
          <img
            ref={photoRef}
            src={BLANK}
            alt=""
            aria-hidden
            decoding="async"
            draggable={false}
            onLoad={(e) => e.currentTarget.naturalWidth > 1 && setLoaded(true)}
            className={cn(
              'absolute inset-0 size-full select-none object-cover transition-[opacity,transform] ease-out motion-reduce:transition-none',
              loaded ? 'scale-100 opacity-100' : 'scale-[1.06] opacity-0',
            )}
            style={{ transitionDuration: '1400ms' }}
          />
        </picture>

        {/* shades: keep the logo and the copy readable over any part of the photo */}
        <div
          className="absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-[hsl(250_30%_4%/0.85)] to-transparent"
          aria-hidden
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[70%] bg-gradient-to-t from-[hsl(250_30%_4%)] via-[hsl(250_30%_4%/0.75)] to-transparent"
          aria-hidden
        />
        <div
          className="absolute -bottom-40 -start-32 size-[480px] rounded-full bg-[hsl(var(--loop-from)/0.35)] blur-[120px]"
          aria-hidden
        />
        <div
          className="absolute -bottom-48 -end-40 size-[420px] rounded-full bg-[hsl(var(--loop-to)/0.25)] blur-[120px]"
          aria-hidden
        />

        <div className="relative flex h-full flex-col justify-between p-9 xl:p-12">
          <div className="flex items-start justify-between gap-4">
            <LogoLockup className="-ms-2 w-40 drop-shadow-[0_8px_30px_rgba(0,0,0,0.55)] xl:w-48" />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85 ring-1 ring-white/15 backdrop-blur-md">
              <MapPin className="size-3.5 text-gold-300" />
              {t('app.location')}
            </span>
          </div>

          <div className="space-y-7">
            <div className="flex items-end justify-between gap-8">
              <div className="max-w-md space-y-5">
                <h2 className="text-balance text-3xl font-semibold leading-[1.15] tracking-tight xl:text-[40px]">
                  {t('auth.brand.headline')}
                </h2>
                <ul className="space-y-2.5">
                  {features.map((f) => (
                    <li key={f.text} className="flex items-center gap-3 text-sm text-white/80">
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-white/10 ring-1 ring-white/15 backdrop-blur-md">
                        <f.icon className="size-3.5 text-gold-300" />
                      </span>
                      {f.text}
                    </li>
                  ))}
                </ul>
              </div>

              {/* glass KPI card */}
              <div className="hidden w-60 shrink-0 animate-fade-in-up rounded-2xl border border-white/15 bg-white/[0.08] p-4 shadow-2xl backdrop-blur-xl xl:block">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[11px] font-medium text-white/65">
                    {t('auth.brand.cardLabel')}
                  </p>
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-emerald-400/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <ArrowUpRight className="size-3 rtl:-scale-x-100" />
                    <span dir="ltr">+12.4%</span>
                  </span>
                </div>
                <p className="mt-1.5 text-xl font-semibold tracking-tight">{currency(24580)}</p>
                <div className="mt-3 flex h-10 items-end gap-1" dir="ltr" aria-hidden>
                  {[38, 52, 44, 63, 58, 74, 92].map((h, i) => (
                    <span
                      key={i}
                      className="flex-1 rounded-t-[3px] bg-gradient-to-t from-[hsl(var(--loop-to))] to-[hsl(var(--brand-400))]"
                      style={{ height: `${h}%`, opacity: i === 6 ? 1 : 0.5 }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <p className="border-t border-white/10 pt-5 text-xs text-white/45">
              © {new Date().getFullYear()} {t('app.company')}
            </p>
          </div>
        </div>
      </div>
    </aside>
  )
}
