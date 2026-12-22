import { Search, SlidersHorizontal, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { activeFilterCount, type MenuFilters } from '../lib/filter-menu'

interface MenuSearchBarProps {
  query: string
  onQueryChange: (query: string) => void
  filters: MenuFilters
  onOpenFilters: () => void
}

export function MenuSearchBar({
  query,
  onQueryChange,
  filters,
  onOpenFilters,
}: MenuSearchBarProps) {
  const { t } = useTranslation()
  const count = activeFilterCount(filters)
  return (
    <div className="flex gap-2" role="search">
      <label className="relative flex-1">
        <span className="sr-only">{t('shop.search.label')}</span>
        <Search
          className="pointer-events-none absolute start-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={t('shop.search.placeholder')}
          enterKeyHint="search"
          autoComplete="off"
          className="h-12 w-full rounded-2xl border border-input bg-card pe-11 ps-11 text-base shadow-soft transition placeholder:text-muted-foreground focus-visible:border-primary/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            className="absolute end-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label={t('shop.search.clear')}
          >
            <X className="size-4" />
          </button>
        )}
      </label>
      <button
        type="button"
        onClick={onOpenFilters}
        className={cn(
          'relative inline-flex h-12 shrink-0 items-center gap-2 rounded-2xl border px-4 text-sm font-medium shadow-soft transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
          count > 0 ? 'border-primary/40 bg-primary/5 text-primary' : 'border-input bg-card',
        )}
        aria-label={count > 0 ? t('shop.filters.open', { count }) : t('shop.filters.title')}
      >
        <SlidersHorizontal className="size-5" aria-hidden />
        <span className="hidden sm:inline">{t('shop.filters.title')}</span>
        {count > 0 && (
          <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
            {count}
          </span>
        )}
      </button>
    </div>
  )
}
