/**
 * Card form helpers for the mock "Pay online" UI. No card data is sent anywhere: only the
 * last four digits go to the API, as a real payment SDK would return them.
 */
export type CardBrand = 'visa' | 'mastercard' | 'amex'

export const digitsOnly = (value: string) => value.replace(/\D/g, '')

export function cardBrand(number: string): CardBrand | null {
  const d = digitsOnly(number)
  if (/^4/.test(d)) return 'visa'
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(d)) return 'mastercard'
  if (/^3[47]/.test(d)) return 'amex'
  return null
}

/** Luhn checksum (catches mistyped digits). */
export function passesLuhn(number: string) {
  const d = digitsOnly(number)
  if (d.length < 12) return false
  let sum = 0
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i])
    if (i % 2 === 1) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
  }
  return sum % 10 === 0
}

export function isValidCardNumber(number: string) {
  const d = digitsOnly(number)
  const length = cardBrand(d) === 'amex' ? 15 : 16
  return d.length === length && passesLuhn(d)
}

/** "4242424242424242" → "4242 4242 4242 4242" (Amex: 4-6-5) */
export function formatCardNumber(value: string) {
  const d = digitsOnly(value)
  if (cardBrand(d) === 'amex') {
    const v = d.slice(0, 15)
    return [v.slice(0, 4), v.slice(4, 10), v.slice(10)].filter(Boolean).join(' ')
  }
  return (d.slice(0, 16).match(/.{1,4}/g) ?? []).join(' ')
}

/** "1228" → "12/28" */
export function formatExpiry(value: string) {
  const d = digitsOnly(value).slice(0, 4)
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
}

/** MM/YY, not in the past (valid through the end of that month). */
export function isValidExpiry(value: string, now = new Date()) {
  const m = value.match(/^(\d{2})\/(\d{2})$/)
  if (!m) return false
  const month = Number(m[1])
  const year = 2000 + Number(m[2])
  if (month < 1 || month > 12) return false
  const endOfMonth = new Date(year, month, 1)
  return endOfMonth > now && year < now.getFullYear() + 20
}

export const isValidCvc = (value: string, brand: CardBrand | null) =>
  brand === 'amex' ? /^\d{4}$/.test(value) : /^\d{3}$/.test(value)

export const last4 = (number: string) => digitsOnly(number).slice(-4)
