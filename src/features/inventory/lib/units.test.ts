import { describe, expect, it } from 'vitest'
import {
  canConvert,
  convertQty,
  displayQty,
  purchaseToStock,
  stockToPurchase,
  UnitMismatchError,
  unitsFor,
} from './units'

describe('unit conversion', () => {
  it('converts within a dimension', () => {
    expect(convertQty(1.5, 'kg', 'g')).toBe(1500)
    expect(convertQty(250, 'ml', 'l')).toBe(0.25)
    expect(convertQty(3, 'piece', 'piece')).toBe(3)
    expect(convertQty(0.1 + 0.2, 'kg', 'g')).toBe(300)
  })

  it('refuses to convert across dimensions', () => {
    expect(canConvert('g', 'ml')).toBe(false)
    expect(() => convertQty(1, 'g', 'ml')).toThrow(UnitMismatchError)
    expect(() => convertQty(1, 'piece', 'kg')).toThrow(UnitMismatchError)
  })

  it('handles purchase units with a factor', () => {
    // 1 carton = 12 bottles × 330 ml
    expect(purchaseToStock(2, 12 * 330)).toBe(7920)
    // 1 sack = 25 kg
    expect(stockToPurchase(12_500, 25_000)).toBe(0.5)
  })

  it('picks a readable display unit', () => {
    expect(displayQty(2500, 'g')).toEqual({ qty: 2.5, unit: 'kg' })
    expect(displayQty(800, 'ml')).toEqual({ qty: 800, unit: 'ml' })
    expect(displayQty(-1200, 'ml')).toEqual({ qty: -1.2, unit: 'l' })
    expect(unitsFor('g')).toEqual(['g', 'kg'])
    expect(unitsFor('piece')).toEqual(['piece'])
  })
})
