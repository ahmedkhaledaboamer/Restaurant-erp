import { Bell, Receipt, Users } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { minutesSince, TABLE_STATUS_STYLE } from '../lib/table-status'
import {
  FLOOR_HEIGHT,
  FLOOR_WIDTH,
  TABLE_STATUSES,
  type TableShape,
  type TableView,
} from '../schemas/table.schema'

export const pct = (value: number, of: number) => `${(value / of) * 100}%`

export const shapeRadius = (shape: TableShape) =>
  shape === 'round' ? 'rounded-full' : 'rounded-2xl'

/** How much a tile can show at its on-screen size, so text never spills out of small tables. */
type TileDetail = 'full' | 'compact' | 'number'

function tileDetail(table: TableView, scale: number): TileDetail {
  // A circle loses its corners: size it by the box that fits inside
  const fit = table.shape === 'round' ? 0.85 : 1
  const w = table.width * scale * fit
  const h = table.height * scale * fit
  if (w >= 76 && h >= 66) return 'full'
  if (w >= 46 && h >= 42) return 'compact'
  return 'number'
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

/**
 * The live floor plan: tables placed on the 1000 × 640 virtual canvas, scaled to the screen.
 * The plan is a physical layout, so it is never mirrored in RTL.
 */
export function FloorCanvas({
  tables,
  now,
  onSelect,
  highlight,
}: {
  tables: TableView[]
  now: number
  onSelect: (table: TableView) => void
  /** Dim every table that is not in this set (waiter "my tables") */
  highlight?: Set<string>
}) {
  const [scale, setScale] = useState(1)
  const observer = useRef<ResizeObserver | null>(null)
  const measure = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect()
    if (!el) return
    observer.current = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width) setScale(entry.contentRect.width / FLOOR_WIDTH)
    })
    observer.current.observe(el)
  }, [])

  return (
    <div className="overflow-auto rounded-2xl border bg-card" data-testid="floor-canvas">
      <div
        ref={measure}
        dir="ltr"
        className="relative min-w-[680px] bg-[radial-gradient(hsl(var(--border))_1px,transparent_1px)] [background-size:20px_20px]"
        style={{ aspectRatio: `${FLOOR_WIDTH} / ${FLOOR_HEIGHT}` }}
      >
        {tables.map((table) => (
          <TableTile
            key={table.id}
            table={table}
            now={now}
            detail={tileDetail(table, scale)}
            dimmed={highlight ? !highlight.has(table.id) : false}
            onSelect={() => onSelect(table)}
          />
        ))}
      </div>
    </div>
  )
}

function TableTile({
  table,
  now,
  detail,
  dimmed,
  onSelect,
}: {
  table: TableView
  now: number
  detail: TileDetail
  dimmed: boolean
  onSelect: () => void
}) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const style = TABLE_STATUS_STYLE[table.status]
  const seated = table.orderIds.length > 0
  const minutes = minutesSince(table.openedAt, now)
  const label = [
    t('tables.table', { number: table.number }),
    t(`tables.status.${table.status}`),
    seated && t('tables.guestsCount', { count: table.guests }),
    seated && t('tables.minutes', { count: minutes }),
    table.waiter?.name,
    seated && currency(table.billAmount),
    table.call && t(`tables.call.${table.call.type}`),
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <button
      type="button"
      onClick={onSelect}
      title={label}
      className={cn(
        'group absolute transition-opacity focus-visible:outline-none',
        dimmed && 'opacity-35',
      )}
      style={{
        left: pct(table.x, FLOOR_WIDTH),
        top: pct(table.y, FLOOR_HEIGHT),
        width: pct(table.width, FLOOR_WIDTH),
        height: pct(table.height, FLOOR_HEIGHT),
      }}
      data-testid="floor-table"
      data-status={table.status}
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-0 border-2 shadow-sm transition group-hover:brightness-95 group-focus-visible:ring-4 group-focus-visible:ring-ring/40 group-active:scale-95',
          shapeRadius(table.shape),
          style.surface,
        )}
        style={{ transform: `rotate(${table.rotation}deg)` }}
      />
      {table.call && (
        <span
          aria-hidden
          className={cn(
            'absolute inset-0 animate-ping border-4 border-info motion-reduce:animate-none',
            shapeRadius(table.shape),
          )}
        />
      )}
      {/* Named by the full summary; the short visible figures are a visual shorthand of it */}
      <span className="sr-only">{label}</span>
      <span
        aria-hidden
        className="relative flex h-full flex-col items-center justify-center gap-0.5 px-1 text-center leading-tight"
      >
        <span
          className={cn(
            'font-bold tabular-nums',
            detail === 'number' ? 'text-base' : 'text-lg sm:text-xl',
          )}
        >
          {table.number}
        </span>
        {detail !== 'number' &&
          (seated ? (
            <>
              <span className="flex items-center gap-1 text-[10px] font-medium tabular-nums sm:text-xs">
                {detail === 'full' && <Users className="size-3" />}
                {detail === 'full' && <>{table.guests} · </>}
                {t('tables.minutesShort', { count: minutes })}
              </span>
              {detail === 'full' && (
                <span className="text-[10px] font-semibold tabular-nums sm:text-xs">
                  {currency(table.billAmount)}
                </span>
              )}
            </>
          ) : (
            <span
              className={cn(
                'flex max-w-full items-center gap-0.5 truncate text-[10px] font-medium sm:text-xs',
                style.text,
              )}
            >
              {table.status === 'reserved' && table.reservation ? (
                table.reservation.name
              ) : detail === 'full' ? (
                t('tables.seats', { count: table.seats })
              ) : (
                <>
                  <Users className="size-3" />
                  {table.seats}
                </>
              )}
            </span>
          ))}
      </span>
      {table.waiter && (
        <span
          aria-hidden
          className="absolute -bottom-1.5 start-0 grid size-6 place-items-center rounded-full border-2 border-card bg-primary text-[9px] font-bold text-primary-foreground"
        >
          {initials(table.waiter.name)}
        </span>
      )}
      {table.call && (
        <span
          aria-hidden
          className="absolute -end-1.5 -top-1.5 grid size-7 place-items-center rounded-full bg-info text-info-foreground shadow"
        >
          {table.call.type === 'bill' ? (
            <Receipt className="size-3.5" />
          ) : (
            <Bell className="size-3.5" />
          )}
        </span>
      )}
    </button>
  )
}

/** Status colours with their meaning (and counts), so colour is never the only signal. */
export function FloorLegend({ tables }: { tables: TableView[] }) {
  const { t } = useTranslation()
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label={t('tables.legend')}>
      {TABLE_STATUSES.map((status) => (
        <li key={status} className="flex items-center gap-1.5">
          <span className={cn('size-3 rounded-full', TABLE_STATUS_STYLE[status].dot)} />
          {t(`tables.status.${status}`)}
          <span className="tabular-nums text-muted-foreground">
            {tables.filter((tb) => tb.status === status).length}
          </span>
        </li>
      ))}
    </ul>
  )
}
