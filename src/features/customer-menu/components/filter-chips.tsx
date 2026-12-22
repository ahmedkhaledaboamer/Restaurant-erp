import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@/hooks/use-locale'
import { DEFAULT_FILTERS, type MenuFilters } from '../lib/filter-menu'

/** Active filters as removable chips. */
export function FilterChips({
  filters,
  onChange,
}: {
  filters: MenuFilters
  onChange: (filters: MenuFilters) => void
}) {
  const { t } = useTranslation()
  const { currency, number } = useLocale()
  const chips: { key: string; label: string; remove: () => void }[] = [
    ...filters.tags.map((tag) => ({
      key: `tag-${tag}`,
      label: t(`shop.tags.${tag}`),
      remove: () => onChange({ ...filters, tags: filters.tags.filter((x) => x !== tag) }),
    })),
    ...filters.excludeAllergens.map((a) => ({
      key: `allergen-${a}`,
      label: t('shop.filters.noAllergen', { allergen: t(`shop.allergens.${a}`) }),
      remove: () =>
        onChange({ ...filters, excludeAllergens: filters.excludeAllergens.filter((x) => x !== a) }),
    })),
    ...(filters.price
      ? [
          {
            key: 'price',
            label: `${currency(filters.price[0])} – ${currency(filters.price[1])}`,
            remove: () => onChange({ ...filters, price: null }),
          },
        ]
      : []),
    ...(filters.calories
      ? [
          {
            key: 'calories',
            label: t('shop.filters.caloriesRange', {
              min: number(filters.calories[0]),
              max: number(filters.calories[1]),
            }),
            remove: () => onChange({ ...filters, calories: null }),
          },
        ]
      : []),
    ...(filters.sort !== 'popular'
      ? [
          {
            key: 'sort',
            label: t(`shop.sort.${filters.sort}`),
            remove: () => onChange({ ...filters, sort: 'popular' }),
          },
        ]
      : []),
  ]
  if (!chips.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={t('shop.filters.active')}>
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.remove}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-primary/25 bg-primary/5 pe-2 ps-3 text-sm font-medium text-primary transition hover:bg-primary/10"
          aria-label={t('shop.filters.removeChip', { filter: chip.label })}
        >
          {chip.label}
          <X className="size-3.5" aria-hidden />
        </button>
      ))}
      <button
        type="button"
        onClick={() => onChange(DEFAULT_FILTERS)}
        className="min-h-9 rounded-full px-3 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        {t('shop.filters.clearAll')}
      </button>
    </div>
  )
}
