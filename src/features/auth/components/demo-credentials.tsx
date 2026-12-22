import { ChevronDown, FlaskConical } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ROLE_COLOR_CLASSES } from '@/features/roles/components/role-badge'
import { cn } from '@/lib/utils'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, ROLE_FIXTURES } from '@/mocks/seed/fixtures'

/** Open by default only where the expanded list still fits without scrolling the page. */
const roomy = () =>
  typeof window === 'undefined' || window.matchMedia('(min-height: 820px)').matches

/** Dev-only panel with one test account per role. Click a chip to fill the form. */
export function DemoCredentials({ onPick }: { onPick: (email: string, password: string) => void }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(roomy)
  const [picked, setPicked] = useState<string | null>(null)
  const ar = i18n.language === 'ar'

  return (
    <div className="rounded-2xl border border-dashed border-primary/25 bg-primary/[0.03] p-1.5 text-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-start transition-colors hover:bg-primary/5"
        aria-expanded={open}
      >
        <FlaskConical className="size-4 shrink-0 text-primary" />
        <span className="text-[13px] font-medium">{t('auth.demo.title')}</span>
        <span className="truncate text-xs text-muted-foreground">· {t('auth.demo.devOnly')}</span>
        <ChevronDown
          className={cn(
            'ms-auto size-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>
      {open && (
        <div className="animate-fade-in-up px-1 pb-1">
          <p className="px-1.5 pb-2 pt-1 text-xs leading-relaxed text-muted-foreground">
            {t('auth.demo.hint')}{' '}
            <code className="ltr-content rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
              {DEMO_PASSWORD}
            </code>
          </p>
          <ul className="grid grid-cols-4 gap-1.5">
            {DEMO_ACCOUNTS.map((a) => {
              const role = ROLE_FIXTURES[a.role]
              const active = picked === a.email
              return (
                <li key={a.email} className="min-w-0">
                  <button
                    type="button"
                    title={a.email}
                    aria-pressed={active}
                    onClick={() => {
                      setPicked(a.email)
                      onPick(a.email, DEMO_PASSWORD)
                    }}
                    className={cn(
                      'w-full rounded-xl border bg-card px-1.5 py-1.5 text-start shadow-soft transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-primary/40 active:translate-y-0 sm:px-2',
                      active && 'border-primary/60 ring-[3px] ring-primary/15',
                    )}
                  >
                    <span className="block truncate text-[11px] font-medium tracking-tight min-[400px]:text-xs">
                      {ar ? role.nameAr : role.nameEn}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                      <span
                        className={cn(
                          'size-1.5 shrink-0 rounded-full',
                          ROLE_COLOR_CLASSES[role.color].dot,
                        )}
                        aria-hidden
                      />
                      <span className="truncate">
                        {t('auth.demo.pin')}{' '}
                        <span className="font-mono font-semibold text-foreground">{a.pin}</span>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
