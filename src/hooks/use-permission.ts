import { useCallback } from 'react'
import { useAppSelector } from '@/app/hooks'
import type { Permission } from '@/lib/modules'

export type PermissionCheck = Permission | Permission[]
export type PermissionMode = 'all' | 'any'

export function hasPermission(
  granted: readonly string[],
  required: PermissionCheck,
  mode: PermissionMode = 'all',
) {
  const list = Array.isArray(required) ? required : [required]
  if (list.length === 0) return true
  return mode === 'all'
    ? list.every((p) => granted.includes(p))
    : list.some((p) => granted.includes(p))
}

/**
 * `usePermission('orders.void')` → boolean
 * `usePermission(['users.edit', 'users.create'], 'any')`
 */
export function usePermission(required: PermissionCheck, mode: PermissionMode = 'all') {
  const granted = useAppSelector((s) => s.auth.permissions)
  return hasPermission(granted, required, mode)
}

/** Returns a checker function — handy when testing many permissions in one component. */
export function usePermissions() {
  const granted = useAppSelector((s) => s.auth.permissions)
  return useCallback(
    (required: PermissionCheck, mode: PermissionMode = 'all') =>
      hasPermission(granted, required, mode),
    [granted],
  )
}
