import { Check, ChevronsUpDown, Store } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { setActiveBranch } from '@/app/ui-slice'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'

export function BranchSwitcher({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const dispatch = useAppDispatch()
  const user = useAppSelector((s) => s.auth.user)
  const activeBranchId = useAppSelector((s) => s.ui.activeBranchId)
  const { data: branches, isPending } = useBranchOptions()

  const mine = useMemo(
    () => (branches ?? []).filter((b) => b.status === 'active' && user?.branchIds.includes(b.id)),
    [branches, user?.branchIds],
  )
  const canSeeAll = mine.length > 1

  // Keep the selection valid for the signed-in user
  useEffect(() => {
    if (!branches || mine.length === 0) return
    const valid = activeBranchId ? mine.some((b) => b.id === activeBranchId) : canSeeAll
    if (!valid) dispatch(setActiveBranch(canSeeAll ? null : mine[0]!.id))
  }, [branches, mine, activeBranchId, canSeeAll, dispatch])

  if (isPending) return <Skeleton className={cn('h-9 w-44 rounded-lg', className)} />

  const current = mine.find((b) => b.id === activeBranchId)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className={cn('h-9 max-w-[220px] justify-start gap-2 px-2 font-normal', className)}
          title={t('topbar.switchBranch')}
        >
          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
            <Store className="size-3.5" />
          </span>
          <span className="flex min-w-0 flex-col items-start leading-tight">
            <span className="hidden text-[10px] font-medium uppercase tracking-wide text-muted-foreground sm:block">
              {t('topbar.branch')}
            </span>
            <span className="truncate text-sm font-medium">
              {current ? localized(current) : t('topbar.allBranches')}
            </span>
          </span>
          <ChevronsUpDown className="ms-auto size-3.5 shrink-0 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>{t('topbar.branches')}</DropdownMenuLabel>
        {canSeeAll && (
          <DropdownMenuItem onSelect={() => dispatch(setActiveBranch(null))}>
            <Store className="text-muted-foreground" />
            {t('topbar.allBranches')}
            {activeBranchId === null && <Check className="ms-auto text-primary" />}
          </DropdownMenuItem>
        )}
        {canSeeAll && <DropdownMenuSeparator />}
        {mine.map((branch) => (
          <DropdownMenuItem key={branch.id} onSelect={() => dispatch(setActiveBranch(branch.id))}>
            <span className="grid size-6 place-items-center rounded bg-muted text-[10px] font-semibold text-muted-foreground">
              {branch.code.slice(0, 3)}
            </span>
            <span className="truncate">{localized(branch)}</span>
            {branch.id === activeBranchId && <Check className="ms-auto text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
