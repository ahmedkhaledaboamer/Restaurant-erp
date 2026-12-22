import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'

/** Floating action bar shown while rows are selected. */
export function BulkActionsBar({
  count,
  onClear,
  children,
}: {
  count: number
  onClear: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  if (count === 0) return null
  return (
    <div
      role="toolbar"
      aria-label={t('table.bulkActions')}
      className="fixed inset-x-0 bottom-6 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-2 rounded-xl border bg-popover p-1.5 ps-3 shadow-elevated animate-in fade-in-0 slide-in-from-bottom-4"
    >
      <span className="whitespace-nowrap text-sm font-medium">
        <span className="me-1 inline-grid min-w-5 place-items-center rounded-md bg-primary px-1 text-xs font-semibold text-primary-foreground">
          {count}
        </span>
        {t('table.selected')}
      </span>
      <Separator orientation="vertical" className="mx-1 h-5" />
      <div className="scrollbar-none flex items-center gap-1 overflow-x-auto">{children}</div>
      <Separator orientation="vertical" className="mx-1 h-5" />
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onClear}
        aria-label={t('table.clearSelection')}
      >
        <X />
      </Button>
    </div>
  )
}
