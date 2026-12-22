import { Link } from '@tanstack/react-router'
import { ExternalLink, Menu, Search, UtensilsCrossed } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Separator } from '@/components/ui/separator'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { BranchSwitcher } from './branch-switcher'
import { CommandPalette } from './command-palette'
import { NotificationsMenu } from './notifications-menu'
import { LanguageSwitcher, ThemeToggle } from './preference-toggles'
import { UserMenu } from './user-menu'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const { t } = useTranslation()
  const [commandOpen, setCommandOpen] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header className="sticky top-0 z-20 flex h-[var(--topbar-height)] items-center gap-2 border-b bg-background/80 px-3 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70 sm:px-4 lg:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenMobileNav}
        aria-label={t('nav.openMenu')}
      >
        <Menu />
      </Button>

      <div data-tour="branch" className="flex min-w-0 shrink">
        <BranchSwitcher className="min-w-0 shrink" />
      </div>

      <Separator orientation="vertical" className="mx-1 hidden h-6 md:block" />

      <button
        type="button"
        onClick={() => setCommandOpen(true)}
        className="hidden h-9 w-full max-w-sm items-center gap-2 rounded-lg border bg-card px-3 text-sm text-muted-foreground shadow-soft transition-colors hover:border-foreground/20 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 md:flex"
        title={t('command.open')}
        data-tour="search"
      >
        <Search className="size-4" />
        <span className="flex-1 truncate text-start">{t('command.trigger')}</span>
        <Kbd aria-hidden>{isMac ? '⌘' : 'Ctrl'}</Kbd>
        <Kbd aria-hidden>K</Kbd>
      </button>

      <div className="ms-auto flex items-center gap-0.5 sm:gap-1">
        {/* The public storefront, so staff can check it or show it to a customer.
            Phones have no room in the bar: there it lives in the account menu. */}
        <SimpleTooltip label={t('topbar.viewMenuHint')}>
          <Button
            variant="outline"
            size="sm"
            className="hidden h-9 gap-1.5 px-3 sm:inline-flex"
            asChild
          >
            <Link to="/menu" target="_blank" rel="noopener">
              <UtensilsCrossed className="text-primary" />
              <span className="sr-only md:not-sr-only">{t('topbar.viewMenu')}</span>
              <ExternalLink className="hidden size-3.5 text-muted-foreground md:block rtl:-scale-x-100" />
            </Link>
          </Button>
        </SimpleTooltip>
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={() => setCommandOpen(true)}
          aria-label={t('command.open')}
        >
          <Search className="text-muted-foreground" />
        </Button>
        <LanguageSwitcher />
        {/* On phones the theme lives in Preferences and the command palette, to keep the bar on one line */}
        <ThemeToggle className="hidden sm:inline-flex" />
        <div data-tour="notifications" className="flex">
          <NotificationsMenu />
        </div>
        <Separator orientation="vertical" className="mx-1 hidden h-6 sm:block" />
        <div data-tour="user" className="flex">
          <UserMenu />
        </div>
      </div>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
    </header>
  )
}
