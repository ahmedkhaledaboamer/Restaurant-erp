import { Link, Outlet, useLocation, useMatches } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppSelector } from '@/app/hooks'
import { Logo } from '@/components/shared/logo'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useSessionSync } from '@/features/auth/api/use-auth'
import { OfflineBanner } from '@/features/orders/components/offline-sync'
import { OpsRuntime } from '@/features/orders/components/ops-runtime'
import { useIdle } from '@/hooks/use-idle'
import { cn } from '@/lib/utils'
import { AppSidebar, SidebarNav } from './app-sidebar'
import { OnboardingTour } from './onboarding-tour'
import { Topbar } from './topbar'
import { useLockScreen } from '@/hooks/use-lock-screen'
import '@/lib/route-chrome'

/** Auto-lock after N idle minutes + Ctrl/⌘+Shift+L to lock immediately. */
function LockWatcher() {
  const minutes = useAppSelector((s) => s.ui.autoLockMinutes)
  const lock = useLockScreen()
  useIdle(minutes, lock)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault()
        lock()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lock])
  return null
}

export function AppLayout() {
  const { t } = useTranslation()
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed)
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = useLocation({ select: (l) => l.pathname })
  useSessionSync()

  // Close the mobile drawer on navigation
  useEffect(() => setMobileOpen(false), [pathname])

  // Full-screen work surfaces (POS, KDS, waiter) bring their own header
  const focus = useMatches({ select: (m) => m.some((r) => r.staticData?.chrome === 'focus') })
  if (focus) {
    return (
      // `relative` so screen-reader-only labels (position: absolute) stay clipped with the rest
      <div className="relative flex h-dvh flex-col overflow-hidden bg-background">
        <main id="main" className="flex min-h-0 flex-1 flex-col">
          <Outlet />
        </main>
        <LockWatcher />
        <OpsRuntime />
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        {t('common.skipToContent')}
      </a>
      <AppSidebar />

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="start" className="w-[280px] bg-sidebar p-0">
          <SheetTitle className="sr-only">{t('nav.main')}</SheetTitle>
          <SheetDescription className="sr-only">{t('nav.mobileDescription')}</SheetDescription>
          <div className="flex h-[var(--topbar-height)] items-center border-b border-sidebar-border px-4">
            <Link to="/">
              <Logo />
            </Link>
          </div>
          <div className="flex-1 overflow-y-auto">
            <SidebarNav onNavigate={() => setMobileOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      <div
        className={cn(
          'flex min-h-dvh flex-col transition-[padding] duration-200 ease-out',
          collapsed ? 'lg:ps-[var(--sidebar-width-collapsed)]' : 'lg:ps-[var(--sidebar-width)]',
        )}
      >
        <Topbar onOpenMobileNav={() => setMobileOpen(true)} />
        <OfflineBanner />
        <main
          id="main"
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
        >
          <Outlet />
        </main>
      </div>
      <LockWatcher />
      <OpsRuntime />
      <OnboardingTour />
    </div>
  )
}
