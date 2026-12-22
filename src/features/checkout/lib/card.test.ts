import { describe, expect, it } from 'vitest'
import {
  cardBrand,
  formatCardNumber,
  formatExpiry,
  isValidCardNumber,
  isValidCvc,
  isValidExpiry,
  last4,
} from './card'

describe('card helpers', () => {
  it('detects brands and validates numbers with Luhn', () => {
    expect(cardBrand('4242')).toBe('visa')
    expect(cardBrand('5555 5555')).toBe('mastercard')
    expect(cardBrand('3782')).toBe('amex')
    expect(isValidCardNumber('4242 4242 4242 4242')).toBe(true)
    expect(isValidCardNumber('4242 4242 4242 4241')).toBe(false)
    expect(isValidCardNumber('3782 822463 10005')).toBe(true)
    expect(isValidCardNumber('4242')).toBe(false)
  })

  it('formats as the customer types', () => {
    expect(formatCardNumber('42424242424242429999')).toBe('4242 4242 4242 4242')
    expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005')
    expect(formatExpiry('1')).toBe('1')
    expect(formatExpiry('1228')).toBe('12/28')
    expect(last4('4242 4242 4242 4242')).toBe('4242')
  })

  it('rejects expired dates and wrong CVC lengths', () => {
    const now = new Date(2026, 11, 20)
    expect(isValidExpiry('12/26', now)).toBe(true)
    expect(isValidExpiry('11/26', now)).toBe(false)
    expect(isValidExpiry('13/27', now)).toBe(false)
    expect(isValidExpiry('1227', now)).toBe(false)
    expect(isValidCvc('123', 'visa')).toBe(true)
    expect(isValidCvc('1234', 'visa')).toBe(false)
    expect(isValidCvc('1234', 'amex')).toBe(true)
  })
})
