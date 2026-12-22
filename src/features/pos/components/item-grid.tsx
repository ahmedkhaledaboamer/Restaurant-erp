import { useVirtualizer } from '@tanstack/react-virtual'
import { Ban, EllipsisVertical, SearchX, Star } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/shared/empty-state'
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { useLongPress } from '../hooks/use-long-press'

const TILE_MIN = 148
const ROW_HEIGHT = 112
const GAP = 8

export const needsOptions = (item: MenuItem) =>
  item.sizes.length > 0 || item.modifierGroups.length > 0

/** Large touch tiles, virtualized by row so long menus stay fast on tablets. */
export function ItemGrid({
  items,
  categoryIndex,
  favorites,
  onAdd,
  onMenu,
}: {
  items: MenuItem[]
  categoryIndex: Map<string, number>
  favorites: string[]
  onAdd: (item: MenuItem) => void
  onMenu: (item: MenuItem) => void
}) {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const columns = Math.max(2, Math.floor((width + GAP) / (TILE_MIN + GAP)))
  const rows = useMemo(() => {
    const out: MenuItem[][] = []
    for (let i = 0; i < items.length; i += columns) out.push(items.slice(i, i + columns))
    return out
  }, [items, columns])

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT + GAP,
    overscan: 4,
  })

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [items])

  const press = useLongPress<MenuItem>({ onLongPress: onMenu, onClick: onAdd })

  if (items.length === 0)
    return (
      <div className="flex-1 overflow-y-auto">
        <EmptyState
          icon={SearchX}
          title={t('pos.menu.empty')}
          description={t('pos.menu.emptyHint')}
          compact
        />
      </div>
    )

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-3" data-testid="item-grid">
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((row) => (
          <div
            key={row.key}
            className="absolute inset-x-0 grid"
            style={{
              top: row.start,
              height: ROW_HEIGHT,
              gap: GAP,
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            }}
          >
            {rows[row.index]!.map((item) => {
              const soldOut = !item.isAvailable
              const hue = ((categoryIndex.get(item.categoryId) ?? 0) * 47 + 265) % 360
              return (
                <div key={item.id} className="relative">
                  <button
                    type="button"
                    {...press(item)}
                    aria-disabled={soldOut}
                    className={cn(
                      'flex h-full w-full select-none flex-col justify-between overflow-hidden rounded-xl border border-s-4 bg-card p-3 text-start shadow-soft transition active:scale-[0.97] active:bg-accent',
                      soldOut && 'bg-muted/60 opacity-60',
                    )}
                    style={{ borderInlineStartColor: `hsl(${hue} 65% 55%)` }}
                    data-testid="item-tile"
                    data-item-id={item.id}
                  >
                    {/* The end padding keeps the name clear of the ⋮ button in the corner */}
                    <span className="line-clamp-2 pe-7 text-[15px] font-semibold leading-snug">
                      {localized(item)}
                    </span>
                    <span className="flex min-w-0 items-end justify-between gap-1">
                      <span className="min-w-0">
                        {item.sizes.length > 0 && (
                          <span className="block text-[11px] leading-tight text-muted-foreground">
                            {t('pos.menu.fromLabel')}
                          </span>
                        )}
                        <span className="block whitespace-nowrap font-semibold tabular-nums text-primary">
                          {currency(item.price)}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        #{item.code}
                      </span>
                    </span>
                    {soldOut && (
                      <span className="absolute inset-x-2 top-1/2 flex -translate-y-1/2 items-center justify-center gap-1 rounded-md bg-destructive px-2 py-1 text-xs font-bold uppercase text-destructive-foreground">
                        <Ban className="size-3.5" />
                        {t('pos.menu.soldOut')}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onMenu(item)}
                    className="absolute end-0 top-0 grid size-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground"
                    aria-label={t('pos.menu.itemActions', { item: localized(item) })}
                  >
                    {favorites.includes(item.id) ? (
                      <Star className="size-4 fill-gold text-gold" />
                    ) : (
                      <EllipsisVertical className="size-4" />
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
