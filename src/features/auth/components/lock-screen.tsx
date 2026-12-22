import { Lock, LogOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppSelector } from '@/app/hooks'
import { LanguageSwitcher, ThemeToggle } from '@/components/layout/preference-toggles'
import { LogoMark } from '@/components/shared/logo'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/errors'
import { useLogout, useUnlock } from '../api/use-auth'
import { LiveClock } from './live-clock'
import { PinPad } from './pin-pad'

export function LockScreen({ redirect }: { redirect?: string }) {
  const { t } = useTranslation()
  const user = useAppSelector((s) => s.auth.user)
  const unlock = useUnlock(redirect)
  const logout = useLogout()
  const [errorKey, setErrorKey] = useState(0)

  if (!user) return null

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background">
      <div
        className="pointer-events-none absolute -top-40 start-1/2 size-[640px] -translate-x-1/2 rounded-full bg-primary/10 blur-[120px] rtl:translate-x-1/2"
        aria-hidden
      />
      <header className="relative flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <LogoMark className="h-6" />
          <Lock className="size-4" />
          {t('auth.lock.locked')}
        </div>
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center gap-10 px-4 pb-10 lg:flex-row lg:gap-24">
        <LiveClock large className="text-center lg:text-start" />
        <div className="flex w-full max-w-sm animate-fade-in-up flex-col items-center gap-6 rounded-3xl border bg-card/80 p-8 shadow-elevated backdrop-blur">
          <div className="flex flex-col items-center gap-3 text-center">
            <UserAvatar name={user.name} src={user.avatarUrl} size="xl" />
            <div>
              <p className="text-lg font-semibold">{user.name}</p>
              <p className="text-sm text-muted-foreground">{t('auth.lock.enterPin')}</p>
            </div>
          </div>
          <PinPad
            onComplete={(pin) => unlock.mutate(pin, { onError: () => setErrorKey((k) => k + 1) })}
            loading={unlock.isPending}
            errorKey={errorKey}
            error={unlock.isError ? getErrorMessage(unlock.error) : null}
          />
          <Button variant="link" className="text-muted-foreground" onClick={() => logout.mutate()}>
            <LogOut className="rtl:-scale-x-100" />
            {t('auth.lock.notYou')}
          </Button>
        </div>
      </main>
    </div>
  )
}
