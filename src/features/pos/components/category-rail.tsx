import { LayoutGrid, Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { MenuCategory } from '@/features/customer-menu/schemas/menu.schema'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'

export const FAVORITES = '__favorites'
export const ALL = '__all'

/** Categories: a column in landscape, a scrolling strip in portrait. */
export function CategoryRail({
  categories,
  counts,
  value,
  onChange,
  orientation,
}: {
  categories: MenuCategory[]
  counts: Record<string, number>
  value: string
  onChange: (id: string) => void
  orientation: 'vertical' | 'horizontal'
}) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const entries = [
    { id: FAVORITES, label: t('pos.menu.favorites'), icon: Star },
    { id: ALL, label: t('pos.menu.all'), icon: LayoutGrid },
    ...categories.map((c) => ({ id: c.id, label: localized(c), icon: null })),
  ]
  const vertical = orientation === 'vertical'
  return (
    <nav
      aria-label={t('pos.menu.categories')}
      className={cn(
        'shrink-0 bg-muted/40',
        vertical
          ? 'flex w-40 flex-col gap-1 overflow-y-auto border-e p-2 xl:w-48'
          : 'flex gap-2 overflow-x-auto border-b px-3 py-2',
      )}
    >
      {entries.map(({ id, label, icon: Icon }) => {
        const active = value === id
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={active}
            className={cn(
              'flex min-h-12 shrink-0 items-center gap-2 rounded-xl px-3 text-start text-sm font-medium transition',
              vertical ? 'w-full' : 'whitespace-nowrap',
              active
                ? 'bg-primary text-primary-foreground shadow-soft'
                : 'text-foreground hover:bg-accent',
            )}
            data-testid="pos-category"
          >
            {Icon && (
              <Icon className={cn('size-4 shrink-0', id === FAVORITES && !active && 'text-gold')} />
            )}
            <span className={cn('min-w-0 flex-1', vertical && 'line-clamp-2')}>{label}</span>
            {counts[id] != null && (
              <span
                className={cn(
                  'text-xs tabular-nums',
                  active ? 'text-primary-foreground' : 'text-muted-foreground',
                )}
              >
                {counts[id]}
              </span>
            )}
          </button>
        )
      })}
    </nav>
  )
}
