import type { Table } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, GripVertical, Rows2, Rows4, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setTableDensity, type TableDensity } from '@/app/ui-slice'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'

/** Density toggle + column visibility + drag/keyboard column reordering. */
export function ViewOptions<TData>({
  table,
  onReset,
}: {
  table: Table<TData>
  onReset: () => void
}) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const density = useAppSelector((s) => s.ui.tableDensity)
  const [dragId, setDragId] = useState<string | null>(null)

  const columns = table.getAllLeafColumns()
  const order = table.getState().columnOrder.length
    ? table.getState().columnOrder
    : columns.map((c) => c.id)
  const movable = order
    .map((id) => columns.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c) && !c!.columnDef.meta?.fixed)

  const move = (id: string, targetId: string) => {
    if (id === targetId) return
    const next = order.filter((x) => x !== id)
    next.splice(
      next.indexOf(targetId) + (order.indexOf(id) < order.indexOf(targetId) ? 1 : 0),
      0,
      id,
    )
    table.setColumnOrder(next)
  }
  const shift = (id: string, delta: -1 | 1) => {
    const idx = movable.findIndex((c) => c.id === id)
    const target = movable[idx + delta]
    if (target) move(id, target.id)
  }

  const densities: { value: TableDensity; icon: typeof Rows2; label: string }[] = [
    { value: 'compact', icon: Rows4, label: t('table.compact') },
    { value: 'normal', icon: Rows2, label: t('table.comfortable') },
  ]

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8">
          <Settings2 />
          <span className="hidden sm:inline">{t('table.view')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-0">
        <div className="space-y-2 p-3">
          <p className="text-xs font-medium text-muted-foreground">{t('table.density')}</p>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup">
            {densities.map((d) => (
              <button
                key={d.value}
                type="button"
                role="radio"
                aria-checked={density === d.value}
                onClick={() => dispatch(setTableDensity(d.value))}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-md py-1 text-xs font-medium text-muted-foreground transition-all',
                  density === d.value && 'bg-card text-foreground shadow-soft',
                )}
              >
                <d.icon className="size-3.5" />
                {d.label}
              </button>
            ))}
          </div>
        </div>
        <Separator />
        <div className="p-1.5">
          <p className="px-1.5 pb-1 pt-1.5 text-xs font-medium text-muted-foreground">
            {t('table.columns')}
          </p>
          <ul className="max-h-72 overflow-y-auto">
            {movable.map((column, i) => (
              <li
                key={column.id}
                draggable
                onDragStart={() => setDragId(column.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => dragId && move(dragId, column.id)}
                onDragEnd={() => setDragId(null)}
                className={cn(
                  'group flex items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-accent',
                  dragId === column.id && 'opacity-40',
                )}
              >
                <GripVertical
                  className="size-3.5 cursor-grab text-muted-foreground/60"
                  aria-hidden
                />
                <label className="flex flex-1 cursor-pointer items-center gap-2 truncate">
                  <Checkbox
                    checked={column.getIsVisible()}
                    disabled={!column.getCanHide()}
                    onCheckedChange={(v) => column.toggleVisibility(Boolean(v))}
                  />
                  <span className="truncate">{column.columnDef.meta?.label ?? column.id}</span>
                </label>
                <div className="flex opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                  <button
                    type="button"
                    className="grid size-6 place-items-center rounded hover:bg-background disabled:opacity-30"
                    onClick={() => shift(column.id, -1)}
                    disabled={i === 0}
                    aria-label={t('table.moveUp')}
                  >
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    className="grid size-6 place-items-center rounded hover:bg-background disabled:opacity-30"
                    onClick={() => shift(column.id, 1)}
                    disabled={i === movable.length - 1}
                    aria-label={t('table.moveDown')}
                  >
                    <ArrowDown className="size-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <Separator />
        <div className="p-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-center text-muted-foreground"
            onClick={onReset}
          >
            {t('table.resetColumns')}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
