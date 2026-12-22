import { Link, useNavigate } from '@tanstack/react-router'
import {
  ExternalLink,
  Lock,
  LogOut,
  SlidersHorizontal,
  UserRound,
  UtensilsCrossed,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppSelector } from '@/app/hooks'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useLogout } from '@/features/auth/api/use-auth'
import { RoleBadge } from '@/features/roles/components/role-badge'
import { useLocale } from '@/hooks/use-locale'
import { useLockScreen } from '@/hooks/use-lock-screen'

export function UserMenu() {
  const { t } = useTranslation()
  const { roleName } = useLocale()
  const user = useAppSelector((s) => s.auth.user)
  const lock = useLockScreen()
  const logout = useLogout()
  const navigate = useNavigate()
  if (!user) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-9 gap-2 px-1.5" title={t('topbar.userMenu')}>
          <span aria-hidden className="contents">
            <UserAvatar name={user.name} src={user.avatarUrl} size="sm" />
          </span>
          <span className="sr-only xl:hidden">{user.name}</span>
          <span className="hidden max-w-[140px] flex-col items-start leading-tight xl:flex">
            <span className="truncate text-sm font-medium">{user.name}</span>
            <span className="truncate text-[11px] text-muted-foreground">{roleName(user)}</span>
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex items-center gap-3 py-2 font-normal">
          <UserAvatar name={user.name} src={user.avatarUrl} size="md" />
          <div className="min-w-0 space-y-1">
            <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
            <p className="ltr-content truncate text-xs text-muted-foreground">{user.email}</p>
            <RoleBadge color={user.roleColor} name={roleName(user)} />
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => void navigate({ to: '/profile' })}>
            <UserRound />
            {t('topbar.profile')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void navigate({ to: '/settings/preferences' })}>
            <SlidersHorizontal />
            {t('topbar.preferences')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={lock}>
            <Lock />
            {t('topbar.lockScreen')}
            <DropdownMenuShortcut>⇧⌘L</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/menu" target="_blank" rel="noopener">
            <UtensilsCrossed />
            {t('topbar.viewMenu')}
            <ExternalLink className="ms-auto size-3.5 text-muted-foreground rtl:-scale-x-100" />
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => logout.mutate()}>
          <LogOut className="rtl:-scale-x-100" />
          {t('topbar.logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
