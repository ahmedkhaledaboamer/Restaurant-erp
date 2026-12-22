import { Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Skeleton } from '@/components/ui/skeleton'
import { useFloor } from '@/features/orders/api/use-ops'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { TABLE_STATUS_STYLE } from '../lib/table-status'
import type { TableStatus, TableView } from '../schemas/table.schema'

/** Tables by area as big status-coloured buttons (choose a table, move/merge targets…). */
export function TablePicker({
  value,
  onPick,
  isDisabled,
  multiple,
  selected = [],
}: {
  value?: string | null
  onPick: (table: TableView) => void
  isDisabled?: (table: TableView) => boolean
  multiple?: boolean
  selected?: string[]
}) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const floor = useFloor()
  const [areaId, setAreaId] = useState<string | null>(null)

  if (!floor.data)
    return (
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: 12 }).map((_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    )

  const area = areaId ?? floor.data.areas[0]?.id
  const tables = floor.data.tables
    .filter((tb) => tb.areaId === area)
    .sort((a, b) => a.number - b.number)

  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto" role="tablist">
        {floor.data.areas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={a.id === area}
            onClick={() => setAreaId(a.id)}
            className={cn(
              'h-11 shrink-0 rounded-xl border px-4 text-sm font-medium',
              a.id === area ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
            )}
          >
            {localized(a)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {tables.map((table) => {
          const style = TABLE_STATUS_STYLE[table.status as TableStatus]
          const on = multiple ? selected.includes(table.id) : value === table.id
          const disabled = isDisabled?.(table) ?? false
          return (
            <button
              key={table.id}
              type="button"
              disabled={disabled}
              onClick={() => onPick(table)}
              aria-pressed={on}
              className={cn(
                'flex min-h-16 flex-col items-center justify-center rounded-xl border-2 text-sm transition disabled:opacity-35',
                style.surface,
                on && 'ring-2 ring-primary ring-offset-2 ring-offset-popover',
              )}
              data-testid="table-pick"
            >
              <span className="text-lg font-bold">{table.number}</span>
              <span className={cn('flex items-center gap-1 text-[11px] font-medium', style.text)}>
                <Users className="size-3" />
                {table.guests || table.seats} · {t(`tables.status.${table.status}`)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
