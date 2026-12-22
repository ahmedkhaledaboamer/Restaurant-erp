import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { type PermissionCheck, type PermissionMode, usePermission } from '@/hooks/use-permission'

interface CanProps {
  permission: PermissionCheck
  mode?: PermissionMode
  /**
   * `hide` (default) renders nothing when the permission is missing.
   * `disable` renders the child with `disabled` set (child must accept `disabled`).
   */
  behavior?: 'hide' | 'disable'
  fallback?: ReactNode
  children: ReactNode
}

/**
 * <Can permission="users.create"><Button>New user</Button></Can>
 * <Can permission="orders.void" behavior="disable"><Button>Void</Button></Can>
 */
export function Can({ permission, mode, behavior = 'hide', fallback = null, children }: CanProps) {
  const allowed = usePermission(permission, mode)
  if (allowed) return <>{children}</>
  if (behavior === 'disable' && isValidElement(children)) {
    return cloneElement(
      children as ReactElement<{ disabled?: boolean; 'aria-disabled'?: boolean }>,
      {
        disabled: true,
        'aria-disabled': true,
      },
    )
  }
  return <>{fallback}</>
}
