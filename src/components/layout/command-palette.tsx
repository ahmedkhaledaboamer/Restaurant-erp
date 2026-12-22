import { useNavigate } from '@tanstack/react-router'
import {
  CornerDownLeft,
  Compass,
  GraduationCap,
  Languages,
  Lock,
  LogOut,
  Moon,
  Palette,
  ShieldPlus,
  SlidersHorizontal,
  Sun,
  UserPlus,
  UserRound,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { setLanguage, setTheme } from '@/app/ui-slice'
import { UserAvatar } from '@/components/shared/user-avatar'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { useLogout } from '@/features/auth/api/use-auth'
import { useUsers } from '@/features/users/api/use-users'
import { useDebouncedValue } from '@/hooks/use-debounce'
import { usePermissions } from '@/hooks/use-permission'
import { useResolvedTheme } from '@/hooks/use-theme'
import { ALL_NAV_ITEMS } from './nav-config'
import { useLockScreen } from '@/hooks/use-lock-screen'
import { COMMAND_ACTIONS, COMMAND_SUB_PAGES } from './command-catalog'
import { restartTour } from './tour-events'

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Ctrl/⌘+K: jump to any page, run an action, or find a user. */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const can = usePermissions()
  const permissions = useAppSelector((s) => s.auth.permissions)
  const language = useAppSelector((s) => s.ui.language)
  const resolvedTheme = useResolvedTheme()
  const lock = useLockScreen()
  const logout = useLogout()
  const [search, setSearch] = useState('')
  const q = useDebouncedValue(search.trim(), 250)

  const canSearchUsers = can('users.view')
  const users = useUsers(
    { page: 1, pageSize: 5, q, sort: [{ id: 'name', desc: false }] },
    { enabled: open && canSearchUsers && q.length >= 2 },
  )

  const run = (fn: () => void) => {
    onOpenChange(false)
    setSearch('')
    fn()
  }

  const pages = ALL_NAV_ITEMS.filter((i) => can(i.permission, i.mode))
  const subPages = COMMAND_SUB_PAGES.filter(
    (p) => p.permission === null || can(p.permission, p.mode),
  )
  const actions = COMMAND_ACTIONS.filter((a) => can(a.permission, a.mode))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        className="top-[15%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 sm:top-[20%]"
      >
        <DialogTitle className="sr-only">{t('command.title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('command.description')}</DialogDescription>
        <Command loop>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder={t('command.placeholder')}
            trailing={<Kbd>Esc</Kbd>}
          />
          <CommandList className="max-h-[min(420px,60vh)]">
            <CommandEmpty>{t('command.empty')}</CommandEmpty>

            {canSearchUsers && q.length >= 2 && (users.data?.data.length ?? 0) > 0 && (
              <CommandGroup heading={t('command.users')}>
                {users.data!.data.map((u) => (
                  <CommandItem
                    key={u.id}
                    value={`user ${u.name} ${u.email}`}
                    onSelect={() =>
                      run(() => void navigate({ to: '/users/$userId', params: { userId: u.id } }))
                    }
                  >
                    <UserAvatar name={u.name} src={u.avatarUrl} size="xs" />
                    <span className="truncate">{u.name}</span>
                    <span className="ltr-content truncate text-xs text-muted-foreground">
                      {u.email}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            <CommandGroup heading={t('command.pages')}>
              {pages.map((item) => (
                <CommandItem
                  key={item.key}
                  value={`page ${t(item.label)} ${item.key}`}
                  onSelect={() =>
                    run(() => void navigate({ to: item.resolveTo?.(permissions) ?? item.to }))
                  }
                >
                  <item.icon className="text-muted-foreground" />
                  {t(item.label)}
                  {item.soon && (
                    <span className="text-xs text-muted-foreground">· {t('common.soon')}</span>
                  )}
                  <CommandShortcut>
                    <CornerDownLeft className="size-3 rtl:-scale-x-100" />
                  </CommandShortcut>
                </CommandItem>
              ))}
              <CommandItem
                value="page profile"
                onSelect={() => run(() => void navigate({ to: '/profile' }))}
              >
                <UserRound className="text-muted-foreground" />
                {t('topbar.profile')}
              </CommandItem>
              <CommandItem
                value="page preferences"
                onSelect={() => run(() => void navigate({ to: '/settings/preferences' }))}
              >
                <SlidersHorizontal className="text-muted-foreground" />
                {t('topbar.preferences')}
              </CommandItem>
              <CommandItem
                value="page design system"
                onSelect={() => run(() => void navigate({ to: '/design' }))}
              >
                <Palette className="text-muted-foreground" />
                {t('nav.design')}
              </CommandItem>
              {subPages.map((page) => {
                const Icon = page.icon ?? Compass
                const label = page.parent ? `${t(page.parent)} · ${t(page.label)}` : t(page.label)
                return (
                  <CommandItem
                    key={page.key}
                    value={`page ${label} ${page.key}`}
                    onSelect={() => run(() => void navigate({ to: page.to } as never))}
                  >
                    <Icon className="text-muted-foreground" />
                    {label}
                  </CommandItem>
                )
              })}
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading={t('command.actions')}>
              {actions.map((action) => (
                <CommandItem
                  key={action.key}
                  value={`action ${t(action.label)} ${action.keywords ?? ''}`}
                  onSelect={() =>
                    run(
                      () =>
                        void navigate({
                          to: action.to,
                          params: action.params,
                          search: action.search,
                        } as never),
                    )
                  }
                >
                  <action.icon className="text-muted-foreground" />
                  {t(action.label)}
                </CommandItem>
              ))}
              {can('users.create') && (
                <CommandItem
                  value="action new user"
                  onSelect={() => run(() => void navigate({ to: '/users', search: { new: '1' } }))}
                >
                  <UserPlus className="text-muted-foreground" />
                  {t('users.newUser')}
                </CommandItem>
              )}
              {can('roles.create') && (
                <CommandItem
                  value="action new role"
                  onSelect={() => run(() => void navigate({ to: '/roles', search: { new: '1' } }))}
                >
                  <ShieldPlus className="text-muted-foreground" />
                  {t('roles.newRole')}
                </CommandItem>
              )}
              <CommandItem
                value="action toggle theme dark light"
                onSelect={() =>
                  run(() => dispatch(setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')))
                }
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="text-muted-foreground" />
                ) : (
                  <Moon className="text-muted-foreground" />
                )}
                {resolvedTheme === 'dark' ? t('command.lightMode') : t('command.darkMode')}
              </CommandItem>
              <CommandItem
                value="action language arabic english"
                onSelect={() => run(() => dispatch(setLanguage(language === 'ar' ? 'en' : 'ar')))}
              >
                <Languages className="text-muted-foreground" />
                {language === 'ar' ? t('command.switchToEnglish') : t('command.switchToArabic')}
              </CommandItem>
              <CommandItem value="action tour guide help" onSelect={() => run(restartTour)}>
                <GraduationCap className="text-muted-foreground" />
                {t('tour.restart')}
              </CommandItem>
              <CommandItem value="action lock screen" onSelect={() => run(lock)}>
                <Lock className="text-muted-foreground" />
                {t('topbar.lockScreen')}
              </CommandItem>
              <CommandItem
                value="action logout sign out"
                onSelect={() => run(() => logout.mutate())}
              >
                <LogOut className="text-muted-foreground rtl:-scale-x-100" />
                {t('topbar.logout')}
              </CommandItem>
            </CommandGroup>
          </CommandList>
          <div className="flex items-center gap-4 border-t px-3 py-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              {t('command.navigate')}
            </span>
            <span className="flex items-center gap-1">
              <Kbd>↵</Kbd>
              {t('command.select')}
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
