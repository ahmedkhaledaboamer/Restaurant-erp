import { describe, expect, it } from 'vitest'
import type { MenuItem } from '../schemas/menu.schema'
import {
  activeFilterCount,
  DEFAULT_FILTERS,
  filterBounds,
  filterItems,
  matchesQuery,
  normalizeSearch,
} from './filter-menu'

const item = (over: Partial<MenuItem>): MenuItem => ({
  id: 'x',
  code: '101',
  categoryId: 'c',
  station: 'grill',
  nameEn: 'Item',
  nameAr: 'صنف',
  descriptionEn: '',
  descriptionAr: '',
  images: [],
  price: 10,
  deliveryPrice: 11,
  calories: 300,
  allergens: [],
  tags: [],
  prepMinutes: 10,
  isAvailable: true,
  availability: null,
  sizes: [],
  modifierGroups: [],
  popularity: 50,
  createdAt: '2026-01-01T00:00:00.000Z',
  isCombo: false,
  ...over,
})

const shawarma = item({
  id: 'shawarma',
  nameEn: 'Chicken Shawarma Wrap',
  nameAr: 'شاورما دجاج',
  descriptionAr: 'مع ثومية وخيار مخلل',
  price: 24,
  deliveryPrice: 27,
  calories: 620,
  allergens: ['gluten'],
  tags: ['bestSeller', 'spicy'],
  popularity: 95,
})
const salad = item({
  id: 'salad',
  nameEn: 'Fattoush Salad',
  nameAr: 'سلطة فتوش',
  price: 32,
  deliveryPrice: 36,
  calories: 280,
  tags: ['vegetarian', 'vegan'],
  popularity: 70,
  createdAt: '2026-06-01T00:00:00.000Z',
})
const brownie = item({
  id: 'brownie',
  nameEn: 'Crème Brûlée',
  nameAr: 'كريم بروليه',
  price: 29,
  deliveryPrice: 32,
  calories: 410,
  allergens: ['dairy', 'eggs'],
  tags: ['vegetarian'],
  popularity: 60,
})
const menu = [salad, brownie, shawarma]

describe('search', () => {
  it('normalises Arabic letter variants and diacritics', () => {
    expect(normalizeSearch('شَاورمَا')).toBe('شاورما')
    expect(normalizeSearch('أكلة')).toBe('اكله')
    expect(normalizeSearch('Crème  Brûlée')).toBe('creme brulee')
  })

  it('matches Arabic and English names and descriptions, every word', () => {
    expect(matchesQuery(shawarma, 'shawarma')).toBe(true)
    expect(matchesQuery(shawarma, 'شاورما')).toBe(true)
    expect(matchesQuery(shawarma, 'ثوميه')).toBe(true) // ة written as ه
    expect(matchesQuery(shawarma, 'chicken wrap')).toBe(true)
    expect(matchesQuery(shawarma, 'chicken salad')).toBe(false)
    expect(matchesQuery(brownie, 'creme')).toBe(true)
    expect(matchesQuery(salad, '   ')).toBe(true)
  })
})

describe('filters', () => {
  it('requires every selected tag', () => {
    const r = filterItems(menu, {
      query: '',
      filters: { ...DEFAULT_FILTERS, tags: ['vegetarian', 'vegan'] },
      orderType: 'pickup',
    })
    expect(r.map((i) => i.id)).toEqual(['salad'])
  })

  it('excludes items with any of the allergens', () => {
    const r = filterItems(menu, {
      query: '',
      filters: { ...DEFAULT_FILTERS, excludeAllergens: ['gluten', 'eggs'] },
      orderType: 'pickup',
    })
    expect(r.map((i) => i.id)).toEqual(['salad'])
  })

  it('uses the price of the current order type', () => {
    const filters = { ...DEFAULT_FILTERS, price: [20, 30] as [number, number] }
    expect(filterItems(menu, { query: '', filters, orderType: 'pickup' }).map((i) => i.id)).toEqual(
      ['shawarma', 'brownie'],
    )
    // Delivery prices: shawarma 27, brownie 32 (out), salad 36 (out)
    expect(
      filterItems(menu, { query: '', filters, orderType: 'delivery' }).map((i) => i.id),
    ).toEqual(['shawarma'])
  })

  it('filters by calories and sorts', () => {
    const calories = [250, 450] as [number, number]
    const byPrice = filterItems(menu, {
      query: '',
      filters: { ...DEFAULT_FILTERS, calories, sort: 'priceDesc' },
      orderType: 'pickup',
    })
    expect(byPrice.map((i) => i.id)).toEqual(['salad', 'brownie'])
    const newest = filterItems(menu, {
      query: '',
      filters: { ...DEFAULT_FILTERS, sort: 'newest' },
      orderType: 'pickup',
    })
    expect(newest[0]!.id).toBe('salad')
    const popular = filterItems(menu, { query: '', filters: DEFAULT_FILTERS, orderType: 'pickup' })
    expect(popular.map((i) => i.id)).toEqual(['shawarma', 'salad', 'brownie'])
  })

  it('computes slider bounds and the active filter count', () => {
    expect(filterBounds(menu, 'pickup')).toEqual({ price: [24, 35], calories: [250, 650] })
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0)
    expect(
      activeFilterCount({ ...DEFAULT_FILTERS, tags: ['vegan'], price: [1, 2], sort: 'newest' }),
    ).toBe(3)
  })
})
