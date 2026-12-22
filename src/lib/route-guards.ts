import { redirect } from '@tanstack/react-router'
import type { RouterContext } from '@/app/router'
import { NAV_GROUPS } from '@/components/layout/nav-config'
import { hasPermission, type PermissionCheck, type PermissionMode } from '@/hooks/use-permission'

/** `beforeLoad: requirePermission('users.view')` — sends users without access to /forbidden. */
export function requirePermission(permission: PermissionCheck, mode: PermissionMode = 'all') {
  return ({ context }: { context: RouterContext }) => {
    const { permissions } = context.store.getState().auth
    if (!hasPermission(permissions, permission, mode)) {
      throw redirect({ to: '/forbidden' })
    }
  }
}

/** First page the user is allowed to see (dashboard for most roles, KDS for kitchen…). */
export function getHomePath(permissions: readonly string[]): string {
  // Floor staff who take orders but don't take payments start in waiter mode
  if (
    hasPermission(permissions, ['tables.view', 'pos.create']) &&
    !hasPermission(permissions, ['pos.pay', 'dashboard.view'], 'any')
  )
    return '/waiter'
  // Kitchen staff start on the KDS even when they can also open the (chef) dashboard
  if (hasPermission(permissions, 'kds.view') && !hasPermission(permissions, 'pos.view'))
    return '/kds'
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (hasPermission(permissions, item.permission, item.mode))
        return item.resolveTo?.(permissions) ?? item.to
    }
  }
  return '/profile'
}

/** Only allow internal redirects (avoid open-redirects through ?redirect=). */
export function safeRedirect(target: string | undefined): string | undefined {
  if (!target || !target.startsWith('/') || target.startsWith('//')) return undefined
  if (['/login', '/pin', '/lock'].some((p) => target.startsWith(p))) return undefined
  return target
}
