import { useAppSelector } from '@/app/hooks'

/**
 * The branch the operations screens work on: the branch picked in the top bar, else the
 * user's first branch (owners on "All branches" still run one floor and one kitchen at a time).
 */
export function useOpsBranchId(): string | null {
  const active = useAppSelector((s) => s.ui.activeBranchId)
  const first = useAppSelector((s) => s.auth.user?.branchIds[0] ?? null)
  return active ?? first
}
