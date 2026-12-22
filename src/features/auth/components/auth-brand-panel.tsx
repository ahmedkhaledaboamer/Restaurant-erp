import { ArrowUpRight, ChefHat, ShieldCheck, Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LogoLockup } from '@/components/shared/logo'
import { useLocale } from '@/hooks/use-locale'

/** Branded illustration side of the split login layout (decorative, hidden on small screens). */
export function AuthBrandPanel() {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const features = [
    { icon: Store, text: t('auth.brand.feature1') },
    { icon: ChefHat, text: t('auth.brand.feature2') },
    { icon: ShieldCheck, text: t('auth.brand.feature3') },
  ]

  return (
    <div className="relative hidden overflow-hidden bg-[hsl(250_22%_5%)] text-white lg:flex lg:flex-col">
      {/* glows in the logo's loop colors (purple → blue) + grid */}
      <div
        className="absolute -start-32 -top-32 size-[520px] rounded-full bg-[hsl(var(--loop-from)/0.32)] blur-[120px]"
        aria-hidden
      />
      <div
        className="absolute -bottom-40 -end-24 size-[460px] rounded-full bg-[hsl(var(--loop-to)/0.32)] blur-[120px]"
        aria-hidden
      />
      <div
        className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]"
        aria-hidden
      />

      <div className="relative flex flex-1 flex-col justify-between p-12 xl:p-16">
        <div className="space-y-1">
          <LogoLockup className="-ms-3 w-52" />
          <p className="text-xs text-white/50">{t('app.location')}</p>
        </div>

        <div className="max-w-lg space-y-8">
          <h2 className="text-4xl font-semibold leading-[1.15] tracking-tight xl:text-[44px]">
            {t('auth.brand.headline')}
          </h2>
          <ul className="space-y-3.5">
            {features.map((f) => (
              <li key={f.text} className="flex items-center gap-3 text-[15px] text-white/80">
                <span className="grid size-8 place-items-center rounded-lg bg-white/10 ring-1 ring-white/10">
                  <f.icon className="size-4 text-gold-300" />
                </span>
                {f.text}
              </li>
            ))}
          </ul>

          {/* floating glass KPI card */}
          <div className="relative w-72 animate-fade-in-up rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-white/60">{t('auth.brand.cardLabel')}</p>
              <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-400/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                <ArrowUpRight className="size-3 rtl:-scale-x-100" />
                <span dir="ltr">+12.4%</span>
              </span>
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight">{currency(24580)}</p>
            <div className="mt-4 flex h-12 items-end gap-1.5" aria-hidden>
              {[38, 52, 44, 63, 58, 74, 92].map((h, i) => (
                <span
                  key={i}
                  className="flex-1 rounded-t-[4px] bg-gradient-to-t from-[hsl(var(--loop-to))] to-[hsl(var(--brand-500))]"
                  style={{ height: `${h}%`, opacity: i === 6 ? 1 : 0.45 }}
                />
              ))}
            </div>
          </div>
        </div>

        <p className="text-xs text-white/40">
          © {new Date().getFullYear()} {t('app.company')}
        </p>
      </div>
    </div>
  )
}
