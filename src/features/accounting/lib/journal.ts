/** Journal arithmetic: always in integer fils so 0.1 + 0.2 never unbalances an entry. */

export const toFils = (aed: number) => Math.round((aed + Number.EPSILON) * 100)
export const fromFils = (fils: number) => fils / 100

export interface DebitCredit {
  debit: number | string
  credit: number | string
}

export function journalTotals(lines: readonly DebitCredit[]) {
  let debit = 0
  let credit = 0
  for (const line of lines) {
    debit += toFils(Number(line.debit) || 0)
    credit += toFils(Number(line.credit) || 0)
  }
  return { debit: fromFils(debit), credit: fromFils(credit), difference: fromFils(debit - credit) }
}

/** Balanced and not empty. */
export function isBalanced(lines: readonly DebitCredit[]) {
  const totals = journalTotals(lines)
  return totals.difference === 0 && totals.debit > 0
}

export type NormalSide = 'debit' | 'credit'
export const normalSide = (type: string): NormalSide =>
  type === 'asset' || type === 'expense' ? 'debit' : 'credit'

/** Balance in the account's normal direction (positive = normal). */
export function signedBalance(type: string, debit: number, credit: number) {
  const fils = toFils(debit) - toFils(credit)
  return fromFils(normalSide(type) === 'debit' ? fils : -fils)
}

/**
 * Adds a balancing line when rounding leaves a few fils over (e.g. VAT split per order).
 * Returns the lines unchanged when they already balance.
 */
export function withRounding<T extends { debit: number; credit: number }>(
  lines: T[],
  make: (debit: number, credit: number) => T,
): T[] {
  const diff = toFils(lines.reduce((s, l) => s + l.debit - l.credit, 0))
  if (diff === 0) return lines
  return [...lines, diff > 0 ? make(0, fromFils(diff)) : make(fromFils(-diff), 0)]
}
