import { Building2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SimpleTooltip } from '@/components/ui/tooltip'
import type { Branch } from '@/features/settings/schemas/settings.schema'
import { useLocale } from '@/hooks/use-locale'

/** "Dubai Mall +2" with the full list in a tooltip; "All branches" when the user has every branch. */
export function UserBranches({
  branchIds,
  branchById,
  totalBranches,
}: {
  branchIds: string[]
  branchById: Map<string, Branch>
  totalBranches: number
}) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const names = branchIds.map((id) => (branchById.has(id) ? localized(branchById.get(id)) : id))

  if (names.length === 0) return <span className="text-muted-foreground">—</span>
  if (totalBranches > 1 && branchIds.length >= totalBranches) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm">
        <Building2 className="size-3.5 text-muted-foreground" aria-hidden />
        {t('users.allBranches')}
      </span>
    )
  }

  const [first, ...rest] = names
  return (
    <span className="inline-flex max-w-52 items-center gap-1.5 text-sm">
      <span className="truncate">{first}</span>
      {rest.length > 0 && (
        <SimpleTooltip label={rest.join(' · ')}>
          <span
            tabIndex={0}
            className="shrink-0 rounded-md bg-muted px-1.5 text-xs font-medium text-muted-foreground"
            data-no-row-click
          >
            +{rest.length}
          </span>
        </SimpleTooltip>
      )}
    </span>
  )
}
