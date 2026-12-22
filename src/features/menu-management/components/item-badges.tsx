import { AlertTriangle, CheckCircle2, EyeOff, ImageOff, PackageX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Badge } from '@/components/ui/badge'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { AdminMenuItem } from '../schemas/menu-admin.schema'

export function ItemThumb({ item, className }: { item: AdminMenuItem; className?: string }) {
  const image = item.images[0]
  return image ? (
    <img
      src={image.src}
      alt=""
      loading="lazy"
      className={cn('size-10 shrink-0 rounded-lg bg-muted object-cover', className)}
    />
  ) : (
    <div
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground/60',
        className,
      )}
    >
      <ImageOff className="size-4" />
    </div>
  )
}

/** Available / sold out (until …) / hidden. */
export function AvailabilityBadge({ item }: { item: AdminMenuItem }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  if (!item.admin.isVisible)
    return (
      <Badge variant="muted">
        <EyeOff />
        {t('bo.menu.availability.hidden')}
      </Badge>
    )
  if (!item.isAvailable)
    return (
      <SimpleTooltip
        label={
          item.admin.soldOutUntil
            ? t('bo.menu.availability.until', { time: f.dateTime(item.admin.soldOutUntil) })
            : t('bo.menu.availability.soldOutToday')
        }
      >
        <Badge variant="destructive" tabIndex={0}>
          <PackageX />
          {t('bo.menu.availability.soldOut')}
        </Badge>
      </SimpleTooltip>
    )
  return (
    <Badge variant="success">
      <CheckCircle2 />
      {t('bo.menu.availability.available')}
    </Badge>
  )
}

/** Food cost % with a warning icon above the threshold (never color alone). */
export function CostPct({
  value,
  threshold,
  className,
}: {
  value: number | null
  threshold: number
  className?: string
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  if (value == null) return <span className="text-muted-foreground">—</span>
  const high = value > threshold
  return (
    <span
      className={cn(
        'num inline-flex items-center gap-1 whitespace-nowrap',
        high && 'font-semibold text-destructive',
        className,
      )}
    >
      {high && <AlertTriangle className="size-3.5" aria-label={t('bo.costing.aboveThreshold')} />}
      {f.pct(value)}
    </span>
  )
}
