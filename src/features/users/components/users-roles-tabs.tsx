import { Link } from '@tanstack/react-router'
import { ShieldCheck, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'

/** Sub-navigation shared by the Users and Roles pages ("Users & Roles" in the sidebar). */
export function UsersRolesTabs({ active }: { active: 'users' | 'roles' }) {
  const { t } = useTranslation()
  const can = usePermissions()
  const tabs = [
    {
      key: 'users',
      to: '/users',
      icon: Users,
      label: t('users.title'),
      allowed: can('users.view'),
    },
    {
      key: 'roles',
      to: '/roles',
      icon: ShieldCheck,
      label: t('roles.title'),
      allowed: can('roles.view'),
    },
  ].filter((tab) => tab.allowed)
  if (tabs.length < 2) return null

  return (
    <nav className="flex h-10 gap-5 border-b" aria-label={t('nav.usersRoles')}>
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          to={tab.to}
          aria-current={active === tab.key ? 'page' : undefined}
          className={cn(
            'relative flex items-center gap-2 px-0.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground',
            'after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full',
            active === tab.key && 'text-foreground after:bg-primary',
          )}
        >
          <tab.icon className="size-4" />
          {tab.label}
        </Link>
      ))}
    </nav>
  )
}
