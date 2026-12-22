import { describe, expect, it } from 'vitest'
import type { MenuItem, Promo } from '@/features/customer-menu/schemas/menu.schema'
import {
  calculateTotals,
  evaluatePromo,
  lineCalories,
  lineKey,
  type PricingSettings,
  unitPrice,
  validateSelections,
} from './pricing'

const EXCLUSIVE: PricingSettings = {
  vatPercent: 5,
  serviceChargePercent: 10,
  pricesIncludeVat: false,
}
const INCLUSIVE: PricingSettings = { ...EXCLUSIVE, pricesIncludeVat: true }
const NOW = new Date('2026-06-01T12:00:00+04:00')

const burger: Pick<MenuItem, 'price' | 'deliveryPrice' | 'calories' | 'sizes' | 'modifierGroups'> =
  {
    price: 48,
    deliveryPrice: 52,
    calories: 780,
    sizes: [
      {
        id: 'single',
        nameEn: 'Single',
        nameAr: 'فردي',
        price: 48,
        deliveryPrice: 52,
        calories: 780,
      },
      {
        id: 'double',
        nameEn: 'Double',
        nameAr: 'دبل',
        price: 62,
        deliveryPrice: 67,
        calories: 1120,
      },
    ],
    modifierGroups: [
      {
        id: 'bread',
        nameEn: 'Bread',
        nameAr: 'الخبز',
        min: 1,
        max: 1,
        options: [
          {
            id: 'brioche',
            nameEn: 'Brioche',
            nameAr: 'بريوش',
            price: 0,
            calories: 0,
            isAvailable: true,
          },
          {
            id: 'gf',
            nameEn: 'Gluten-free',
            nameAr: 'خالٍ من الغلوتين',
            price: 4,
            calories: -40,
            isAvailable: true,
          },
          {
            id: 'potato',
            nameEn: 'Potato bun',
            nameAr: 'خبز البطاطس',
            price: 2,
            calories: 30,
            isAvailable: false,
          },
        ],
      },
      {
        id: 'extras',
        nameEn: 'Extras',
        nameAr: 'إضافات',
        min: 0,
        max: 5,
        options: [
          {
            id: 'cheese',
            nameEn: 'Cheese',
            nameAr: 'جبن',
            price: 3.5,
            calories: 90,
            isAvailable: true,
          },
          {
            id: 'jalapeno',
            nameEn: 'Jalapeño',
            nameAr: 'هالبينو',
            price: 2.25,
            calories: 5,
            isAvailable: true,
          },
          { id: 'egg', nameEn: 'Egg', nameAr: 'بيض', price: 4, calories: 90, isAvailable: true },
        ],
      },
    ],
  }

const promo = (overrides: Partial<Promo> = {}): Promo => ({
  code: 'TEST',
  type: 'percent',
  value: 10,
  minOrder: 0,
  maxDiscount: null,
  expiresAt: null,
  orderTypes: null,
  descriptionEn: '',
  descriptionAr: '',
  ...overrides,
})

describe('unitPrice (size + modifiers)', () => {
  it('uses the size price for dine-in / pickup and the delivery price for delivery', () => {
    expect(unitPrice(burger, 'double', {}, 'dineIn')).toBe(62)
    expect(unitPrice(burger, 'double', {}, 'pickup')).toBe(62)
    expect(unitPrice(burger, 'double', {}, 'delivery')).toBe(67)
  })

  it('falls back to the item price when no size is chosen', () => {
    expect(unitPrice({ ...burger, sizes: [] }, null, {}, 'dineIn')).toBe(48)
  })

  it('adds every selected modifier without floating point drift', () => {
    const sel = { bread: ['gf'], extras: ['cheese', 'jalapeno', 'egg'] }
    // 48 + 4 + 3.5 + 2.25 + 4
    expect(unitPrice(burger, 'single', sel, 'dineIn')).toBe(61.75)
    expect(unitPrice(burger, 'single', sel, 'delivery')).toBe(65.75)
  })

  it('counts calories of the size and modifiers', () => {
    expect(lineCalories(burger, 'double', { bread: ['gf'], extras: ['cheese'] })).toBe(1170)
  })
})

describe('validateSelections', () => {
  it('requires a size when the item has sizes', () => {
    expect(validateSelections(burger, null, { bread: ['brioche'] })).toEqual([{ kind: 'size' }])
  })

  it('enforces required groups and max choices', () => {
    const issues = validateSelections(burger, 'single', {
      extras: ['cheese', 'jalapeno', 'egg', 'cheese', 'egg', 'jalapeno'],
    })
    expect(issues).toContainEqual({ kind: 'min', groupId: 'bread', min: 1 })
    expect(issues).toContainEqual({ kind: 'max', groupId: 'extras', max: 5 })
  })

  it('rejects unavailable options', () => {
    expect(validateSelections(burger, 'single', { bread: ['potato'] })).toEqual([
      { kind: 'unavailable', groupId: 'bread', optionId: 'potato' },
    ])
  })

  it('accepts a valid set of choices', () => {
    expect(validateSelections(burger, 'double', { bread: ['brioche'], extras: [] })).toEqual([])
  })
})

describe('lineKey', () => {
  const base = { itemId: 'burger', sizeId: 'single', note: '' }
  it('treats the same choices in any order as the same line', () => {
    expect(lineKey({ ...base, modifiers: { extras: ['egg', 'cheese'], bread: ['gf'] } })).toBe(
      lineKey({ ...base, modifiers: { bread: ['gf'], extras: ['cheese', 'egg'], empty: [] } }),
    )
  })
  it('separates lines with different modifiers or notes', () => {
    const a = lineKey({ ...base, modifiers: { bread: ['gf'] } })
    expect(lineKey({ ...base, modifiers: { bread: ['brioche'] } })).not.toBe(a)
    expect(lineKey({ ...base, modifiers: { bread: ['gf'] }, note: 'No onions' })).not.toBe(a)
  })
})

describe('evaluatePromo', () => {
  it('applies a percent promo with a cap', () => {
    expect(evaluatePromo(promo({ value: 20, maxDiscount: 30 }), 200, 'pickup', NOW)).toEqual({
      status: 'applied',
      discount: 30,
      shortfall: 0,
    })
  })

  it('never discounts more than the subtotal on fixed promos', () => {
    expect(evaluatePromo(promo({ type: 'fixed', value: 50 }), 35.5, 'pickup', NOW).discount).toBe(
      35.5,
    )
  })

  it('reports the shortfall when the minimum is not met', () => {
    expect(evaluatePromo(promo({ minOrder: 100 }), 87.25, 'pickup', NOW)).toEqual({
      status: 'minNotMet',
      discount: 0,
      shortfall: 12.75,
    })
  })

  it('rejects expired promos and promos for other order types', () => {
    expect(
      evaluatePromo(promo({ expiresAt: '2026-05-31T23:59:59+04:00' }), 100, 'pickup', NOW).status,
    ).toBe('expired')
    expect(evaluatePromo(promo({ orderTypes: ['delivery'] }), 100, 'dineIn', NOW).status).toBe(
      'notForOrderType',
    )
  })
})

describe('calculateTotals', () => {
  const lines = [
    { unitPrice: 61.75, quantity: 2 }, // 123.50
    { unitPrice: 18, quantity: 1 }, // 18.00
  ]

  it('adds VAT on top when prices exclude VAT (pickup: no service charge, no delivery)', () => {
    const t = calculateTotals({ lines, orderType: 'pickup', settings: EXCLUSIVE, now: NOW })
    expect(t).toMatchObject({
      itemCount: 3,
      subtotal: 141.5,
      discount: 0,
      serviceCharge: 0,
      deliveryFee: 0,
      vat: 7.08, // 141.50 × 5% = 7.075 → 7.08
      vatIncluded: false,
      total: 148.58,
    })
  })

  it('charges service on the discounted subtotal for dine-in, and VAT on both', () => {
    const t = calculateTotals({
      lines,
      orderType: 'dineIn',
      settings: EXCLUSIVE,
      promo: promo({ value: 10 }),
      now: NOW,
    })
    // discount 14.15 → net 127.35 → service 12.74 (12.735) → taxable 140.09 → VAT 7.00 (7.0045)
    expect(t).toMatchObject({
      discount: 14.15,
      serviceCharge: 12.74,
      serviceChargeRate: 10,
      vat: 7,
      total: 147.09,
      promoStatus: 'applied',
    })
  })

  it('adds the zone delivery fee (subject to VAT) on delivery orders only', () => {
    const zone = { fee: 9, freeDeliveryOver: null }
    const delivery = calculateTotals({
      lines,
      orderType: 'delivery',
      settings: EXCLUSIVE,
      zone,
      now: NOW,
    })
    expect(delivery.deliveryFee).toBe(9)
    expect(delivery.vat).toBe(7.53) // (141.50 + 9) × 5% = 7.525
    expect(delivery.total).toBe(158.03)

    const pickup = calculateTotals({
      lines,
      orderType: 'pickup',
      settings: EXCLUSIVE,
      zone,
      now: NOW,
    })
    expect(pickup.deliveryFee).toBe(0)
  })

  it('waives the delivery fee above the free-delivery threshold (after discount)', () => {
    const zone = { fee: 9, freeDeliveryOver: 130 }
    const free = calculateTotals({
      lines,
      orderType: 'delivery',
      settings: EXCLUSIVE,
      zone,
      now: NOW,
    })
    expect(free).toMatchObject({ deliveryFee: 0, deliveryFeeWaived: true })

    const discounted = calculateTotals({
      lines,
      orderType: 'delivery',
      settings: EXCLUSIVE,
      zone,
      promo: promo({ type: 'fixed', value: 20 }), // net 121.50 < 130
      now: NOW,
    })
    expect(discounted).toMatchObject({ deliveryFee: 9, deliveryFeeWaived: false })
  })

  it('extracts VAT without adding it when prices include VAT', () => {
    const t = calculateTotals({ lines, orderType: 'dineIn', settings: INCLUSIVE, now: NOW })
    // service 14.15 → gross 155.65 → VAT included 155.65 × 5/105 = 7.4119 → 7.41
    expect(t).toMatchObject({ serviceCharge: 14.15, vat: 7.41, vatIncluded: true, total: 155.65 })
  })

  it('ignores a promo whose minimum is not met and reports the shortfall', () => {
    const t = calculateTotals({
      lines,
      orderType: 'pickup',
      settings: INCLUSIVE,
      promo: promo({ minOrder: 150 }),
      now: NOW,
    })
    expect(t).toMatchObject({
      discount: 0,
      promoStatus: 'minNotMet',
      promoShortfall: 8.5,
      total: 141.5,
    })
  })

  it('returns zeros for an empty cart (no delivery fee either)', () => {
    const t = calculateTotals({
      lines: [],
      orderType: 'delivery',
      settings: EXCLUSIVE,
      zone: { fee: 9, freeDeliveryOver: null },
      now: NOW,
    })
    expect(t).toMatchObject({ itemCount: 0, subtotal: 0, deliveryFee: 0, vat: 0, total: 0 })
  })
})
