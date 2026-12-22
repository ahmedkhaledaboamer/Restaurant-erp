/** Purchase totals in integer fils: subtotal → VAT (on the subtotal) → total. */
export interface PoTotalLine {
  qty: number
  /** AED per purchase unit, excl. VAT */
  unitPrice: number
}

export interface PoTotals {
  subtotal: number
  vat: number
  total: number
}

const toFils = (aed: number) => Math.round((aed + Number.EPSILON) * 100)

export function lineTotal(line: PoTotalLine) {
  return toFils(line.qty * line.unitPrice) / 100
}

export function poTotals(lines: PoTotalLine[], vatRate = 5): PoTotals {
  const subtotal = lines.reduce((sum, l) => sum + toFils(l.qty * l.unitPrice), 0)
  const vat = Math.round((subtotal * vatRate) / 100)
  return { subtotal: subtotal / 100, vat: vat / 100, total: (subtotal + vat) / 100 }
}

/** Price change vs the PO / last price, in % (null when there is nothing to compare). */
export function priceChangePct(previous: number | null | undefined, current: number) {
  if (!previous || previous <= 0) return null
  return Math.round(((current - previous) / previous) * 1000) / 10
}
