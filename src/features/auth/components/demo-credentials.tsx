import { ChevronDown, FlaskConical } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RoleBadge } from '@/features/roles/components/role-badge'
import { cn } from '@/lib/utils'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, ROLE_FIXTURES } from '@/mocks/seed/fixtures'

/** Dev-only panel listing one test account per role. Click a row to fill the form. */
export function DemoCredentials({ onPick }: { onPick: (email: string, password: string) => void }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(true)
  const ar = i18n.language === 'ar'

  return (
    <div className="rounded-xl border border-dashed border-primary/30 bg-primary/[0.03] text-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-4 py-3 text-start"
        aria-expanded={open}
      >
        <FlaskConical className="size-4 text-primary" />
        <span className="font-medium">{t('auth.demo.title')}</span>
        <span className="text-xs text-muted-foreground">· {t('auth.demo.devOnly')}</span>
        <ChevronDown
          className={cn(
            'ms-auto size-4 text-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>
      {open && (
        <div className="border-t border-dashed border-primary/20 px-2 pb-2 pt-1">
          <p className="px-2 py-1.5 text-xs text-muted-foreground">
            {t('auth.demo.hint')}{' '}
            <code className="ltr-content rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
              {DEMO_PASSWORD}
            </code>
          </p>
          <ul className="grid gap-0.5 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map((a) => {
              const role = ROLE_FIXTURES[a.role]
              return (
                <li key={a.email}>
                  <button
                    type="button"
                    onClick={() => onPick(a.email, DEMO_PASSWORD)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-background"
                  >
                    <span className="min-w-0">
                      <RoleBadge color={role.color} name={ar ? role.nameAr : role.nameEn} />
                      <span className="ltr-content mt-0.5 block truncate text-[11px] text-muted-foreground">
                        {a.email}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {t('auth.demo.pin')}{' '}
                      <span className="font-mono font-semibold text-foreground">{a.pin}</span>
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
