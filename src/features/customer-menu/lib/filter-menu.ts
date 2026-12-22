import { basePrice } from '@/features/cart/lib/pricing'
import type { Allergen, DietaryTag, MenuItem, MenuSort, OrderType } from '../schemas/menu.schema'

export interface MenuFilters {
  /** Items must have every selected tag */
  tags: DietaryTag[]
  /** Items containing any of these allergens are hidden */
  excludeAllergens: Allergen[]
  /** Null = no limit */
  price: [number, number] | null
  calories: [number, number] | null
  sort: MenuSort
}

export const DEFAULT_FILTERS: MenuFilters = {
  tags: [],
  excludeAllergens: [],
  price: null,
  calories: null,
  sort: 'popular',
}

/**
 * Case-, accent- and spelling-insensitive text for search: Arabic diacritics and tatweel are
 * removed and common letter variants unified (أ إ آ → ا, ة → ه, ى → ي), so "شاورما" matches
 * "شَاورمَا" and "Crème" matches "creme".
 */
export function normalizeSearch(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
}

const haystackCache = new WeakMap<MenuItem, string>()
function haystack(item: MenuItem) {
  let text = haystackCache.get(item)
  if (text === undefined) {
    text = normalizeSearch(
      [item.nameEn, item.nameAr, item.descriptionEn, item.descriptionAr].join(' '),
    )
    haystackCache.set(item, text)
  }
  return text
}

/** Every word of the query must appear in the item's Arabic or English name or description. */
export function matchesQuery(item: MenuItem, query: string) {
  const words = normalizeSearch(query).split(' ').filter(Boolean)
  if (!words.length) return true
  const text = haystack(item)
  return words.every((w) => text.includes(w))
}

/** Lowest calories across sizes (what the card shows as "from"). */
export const itemCalories = (item: MenuItem) =>
  item.sizes.length ? Math.min(...item.sizes.map((s) => s.calories)) : item.calories

/** The "from" price the card shows for this order type. */
export const itemPrice = (item: MenuItem, orderType: OrderType) =>
  item.sizes.length
    ? Math.min(...item.sizes.map((s) => (orderType === 'delivery' ? s.deliveryPrice : s.price)))
    : basePrice(item, null, orderType)

export function filterItems(
  items: MenuItem[],
  { query, filters, orderType }: { query: string; filters: MenuFilters; orderType: OrderType },
) {
  const result = items.filter((item) => {
    if (!matchesQuery(item, query)) return false
    if (filters.tags.some((tag) => !item.tags.includes(tag))) return false
    if (filters.excludeAllergens.some((a) => item.allergens.includes(a))) return false
    if (filters.price) {
      const price = itemPrice(item, orderType)
      if (price < filters.price[0] || price > filters.price[1]) return false
    }
    if (filters.calories) {
      const kcal = itemCalories(item)
      if (kcal < filters.calories[0] || kcal > filters.calories[1]) return false
    }
    return true
  })
  return sortItems(result, filters.sort, orderType)
}

export function sortItems(items: MenuItem[], sort: MenuSort, orderType: OrderType) {
  const sorted = [...items]
  switch (sort) {
    case 'priceAsc':
      return sorted.sort((a, b) => itemPrice(a, orderType) - itemPrice(b, orderType))
    case 'priceDesc':
      return sorted.sort((a, b) => itemPrice(b, orderType) - itemPrice(a, orderType))
    case 'newest':
      return sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    default:
      return sorted.sort((a, b) => b.popularity - a.popularity)
  }
}

/** Slider bounds, rounded outwards to friendly steps. */
export function filterBounds(items: MenuItem[], orderType: OrderType) {
  if (!items.length)
    return { price: [0, 0] as [number, number], calories: [0, 0] as [number, number] }
  const prices = items.map((i) => itemPrice(i, orderType))
  const kcal = items.map(itemCalories)
  return {
    price: [Math.floor(Math.min(...prices)), Math.ceil(Math.max(...prices) / 5) * 5] as [
      number,
      number,
    ],
    calories: [Math.floor(Math.min(...kcal) / 50) * 50, Math.ceil(Math.max(...kcal) / 50) * 50] as [
      number,
      number,
    ],
  }
}

/** How many filter groups are active (for the badge on the Filters button). */
export const activeFilterCount = (f: MenuFilters) =>
  f.tags.length +
  f.excludeAllergens.length +
  (f.price ? 1 : 0) +
  (f.calories ? 1 : 0) +
  (f.sort !== 'popular' ? 1 : 0)
