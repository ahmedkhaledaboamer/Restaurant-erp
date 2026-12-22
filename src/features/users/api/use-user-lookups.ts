import { useMemo } from 'react'
import { useRoles } from '@/features/roles/api/use-roles'
import type { Role } from '@/features/roles/schemas/role.schema'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import type { Branch } from '@/features/settings/schemas/settings.schema'

const NO_ROLES: Role[] = []
const NO_BRANCHES: Branch[] = []

/** Roles and branches indexed by id — used to render user rows and forms. */
export function useUserLookups() {
  const roles = useRoles()
  const branches = useBranchOptions()

  return useMemo(() => {
    const roleList = roles.data ?? NO_ROLES
    const branchList = branches.data ?? NO_BRANCHES
    return {
      roles: roleList,
      branches: branchList,
      roleById: new Map(roleList.map((r) => [r.id, r])),
      branchById: new Map(branchList.map((b) => [b.id, b])),
      isLoading: roles.isPending || branches.isPending,
    }
  }, [roles.data, roles.isPending, branches.data, branches.isPending])
}

export type UserLookups = ReturnType<typeof useUserLookups>
