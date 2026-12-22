import { RotateCcw, Save } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/** Two-column settings block: title + help on the start side, fields in a card. */
export function SettingsSection({
  id,
  title,
  description,
  children,
  className,
}: {
  id: string
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:gap-8',
        className,
      )}
    >
      <div className="space-y-1">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      <Card>
        <CardContent className="space-y-5 p-5 sm:p-6">{children}</CardContent>
      </Card>
    </section>
  )
}

/** Sticky bottom bar with Discard / Save, shown while a settings form is dirty. */
export function UnsavedChangesBar({
  visible,
  saving,
  onDiscard,
  label,
  discardLabel,
  saveLabel,
}: {
  visible: boolean
  saving: boolean
  onDiscard: () => void
  label: string
  discardLabel: string
  saveLabel: string
}) {
  if (!visible) return null
  return (
    <div
      role="region"
      aria-label={label}
      className="fixed inset-x-0 bottom-6 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-xl border bg-popover p-2 ps-4 shadow-elevated animate-in fade-in-0 slide-in-from-bottom-4"
    >
      <span className="flex items-center gap-2 text-sm font-medium">
        <span className="size-2 animate-pulse rounded-full bg-warning" aria-hidden />
        {label}
      </span>
      <Button type="button" variant="ghost" size="sm" onClick={onDiscard} disabled={saving}>
        <RotateCcw />
        {discardLabel}
      </Button>
      <Button type="submit" size="sm" loading={saving}>
        <Save />
        {saveLabel}
      </Button>
    </div>
  )
}
