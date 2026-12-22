import { Check } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ResponsiveSheet } from '@/components/storefront/responsive-sheet'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { DEFAULT_FILTERS, type MenuFilters } from '../lib/filter-menu'
import { ALLERGENS, DIETARY_TAGS, MENU_SORTS } from '../schemas/menu.schema'
import { TagIcon } from './tag-icon'

interface FiltersSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  filters: MenuFilters
  onApply: (filters: MenuFilters) => void
  bounds: { price: [number, number]; calories: [number, number] }
  /** Live count for the "Show N dishes" button */
  countFor: (filters: MenuFilters) => number
}

export function FiltersSheet(props: FiltersSheetProps) {
  const { t } = useTranslation()
  return (
    <ResponsiveSheet
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t('shop.filters.title')}
      description={t('shop.filters.description')}
    >
      {/* Remount on open so the draft starts from the applied filters */}
      {props.open && <FiltersForm {...props} />}
    </ResponsiveSheet>
  )
}

function FiltersForm({ filters, onApply, onOpenChange, bounds, countFor }: FiltersSheetProps) {
  const { t } = useTranslation()
  const { currency, number } = useLocale()
  const [draft, setDraft] = useState(filters)
  const count = countFor(draft)
  const toggle = <T,>(list: T[], value: T) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
  const price = draft.price ?? bounds.price
  const calories = draft.calories ?? bounds.calories

  return (
    <div className="mt-5 space-y-7">
      <fieldset>
        <legend className="mb-3 text-sm font-semibold">{t('shop.filters.dietary')}</legend>
        <div className="flex flex-wrap gap-2">
          {DIETARY_TAGS.map((tag) => {
            const on = draft.tags.includes(tag)
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={on}
                onClick={() => setDraft({ ...draft, tags: toggle(draft.tags, tag) })}
                className={cn(
                  'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition',
                  on
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-input bg-card hover:bg-accent',
                )}
              >
                <TagIcon tag={tag} className="size-4" />
                {t(`shop.tags.${tag}`)}
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm font-semibold">{t('shop.filters.allergens')}</legend>
        <p className="mb-3 text-xs text-muted-foreground">{t('shop.filters.allergensHint')}</p>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => {
            const on = draft.excludeAllergens.includes(a)
            return (
              <button
                key={a}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setDraft({ ...draft, excludeAllergens: toggle(draft.excludeAllergens, a) })
                }
                className={cn(
                  'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition',
                  on
                    ? 'border-destructive/40 bg-destructive/10 text-destructive line-through decoration-2'
                    : 'border-input bg-card hover:bg-accent',
                )}
              >
                {t(`shop.allergens.${a}`)}
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <div className="mb-1 flex items-baseline justify-between gap-3">
          <legend className="text-sm font-semibold">{t('shop.filters.price')}</legend>
          <span className="text-sm tabular-nums text-muted-foreground">
            {currency(price[0])} – {currency(price[1])}
          </span>
        </div>
        <Slider
          min={bounds.price[0]}
          max={bounds.price[1]}
          step={1}
          minStepsBetweenThumbs={1}
          value={price}
          onValueChange={(v) => setDraft({ ...draft, price: [v[0]!, v[1]!] })}
          thumbLabels={[t('shop.filters.minPrice'), t('shop.filters.maxPrice')]}
        />
      </fieldset>

      <fieldset>
        <div className="mb-1 flex items-baseline justify-between gap-3">
          <legend className="text-sm font-semibold">{t('shop.filters.calories')}</legend>
          <span className="text-sm tabular-nums text-muted-foreground">
            {t('shop.filters.caloriesRange', {
              min: number(calories[0]),
              max: number(calories[1]),
            })}
          </span>
        </div>
        <Slider
          min={bounds.calories[0]}
          max={bounds.calories[1]}
          step={50}
          minStepsBetweenThumbs={1}
          value={calories}
          onValueChange={(v) => setDraft({ ...draft, calories: [v[0]!, v[1]!] })}
          thumbLabels={[t('shop.filters.minCalories'), t('shop.filters.maxCalories')]}
        />
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-semibold">{t('shop.filters.sort')}</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {MENU_SORTS.map((sort) => {
            const on = draft.sort === sort
            return (
              <button
                key={sort}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setDraft({ ...draft, sort })}
                className={cn(
                  'flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 text-start text-sm font-medium transition',
                  on ? 'border-primary bg-primary/5 text-primary' : 'border-input hover:bg-accent',
                )}
              >
                {t(`shop.sort.${sort}`)}
                {on && <Check className="size-4" aria-hidden />}
              </button>
            )
          })}
        </div>
      </fieldset>

      <div className="sticky bottom-0 -mx-5 flex gap-2 border-t bg-background px-5 pt-3 sm:-mx-6 sm:px-6">
        <Button
          variant="outline"
          size="xl"
          className="flex-1"
          onClick={() => setDraft(DEFAULT_FILTERS)}
        >
          {t('shop.filters.reset')}
        </Button>
        <Button
          size="xl"
          className="flex-[2]"
          onClick={() => {
            const normalized: typeof draft = {
              ...draft,
              // A range at the full bounds is "no filter"
              price:
                draft.price &&
                (draft.price[0] > bounds.price[0] || draft.price[1] < bounds.price[1])
                  ? draft.price
                  : null,
              calories:
                draft.calories &&
                (draft.calories[0] > bounds.calories[0] || draft.calories[1] < bounds.calories[1])
                  ? draft.calories
                  : null,
            }
            onApply(normalized)
            onOpenChange(false)
          }}
        >
          {t('shop.filters.show', { count })}
        </Button>
      </div>
    </div>
  )
}
