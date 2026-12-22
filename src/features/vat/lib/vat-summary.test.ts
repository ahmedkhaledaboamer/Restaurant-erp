import { describe, expect, it } from 'vitest'
import { buildVatSummary, vatInside } from './vat-summary'

const period = { from: '2026-10-01', to: '2026-12-31' }
const doc = (
  kind: 'sales' | 'refund' | 'purchase' | 'supplierReturn' | 'expense',
  base: number,
  vat: number,
  date = '2026-11-05',
) => ({
  kind,
  base,
  vat,
  date,
  emirate: 'dubai' as const,
})

describe('VAT summary', () => {
  const summary = buildVatSummary(
    [
      doc('sales', 100_000, 5_000, '2026-10-10'),
      doc('sales', 50_000.1, 2_500.01, '2026-11-10'),
      doc('refund', -1_000, -50, '2026-11-12'),
      doc('purchase', 30_000, 1_500, '2026-10-20'),
      doc('expense', 10_000, 500, '2026-12-01'),
      doc('supplierReturn', -200, -10, '2026-12-03'),
    ],
    period,
    5,
  )

  it('nets output VAT (sales − refunds) against input VAT (purchases + expenses − returns)', () => {
    expect(summary.outputBase).toBe(149_000.1)
    expect(summary.outputVat).toBe(7_450.01)
    expect(summary.inputBase).toBe(39_800)
    expect(summary.inputVat).toBe(1_990)
    expect(summary.netVat).toBe(5_460.01)
  })

  it('fills the return boxes: Dubai supplies in 1b, expenses in 9, payable in 14', () => {
    const box = (b: string) => summary.boxes.find((x) => x.box === b)!
    expect(box('1b')).toMatchObject({ base: 149_000.1, vat: 7_450.01 })
    expect(box('1a')).toMatchObject({ base: 0, vat: 0 })
    expect(box('9')).toMatchObject({ base: 39_800, vat: 1_990 })
    expect(box('12').vat).toBe(7_450.01)
    expect(box('13').vat).toBe(1_990)
    expect(box('14').vat).toBe(5_460.01)
  })

  it('splits by month and extracts VAT from inclusive prices', () => {
    expect(summary.byMonth.map((m) => m.month)).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(summary.byMonth[1]).toEqual({ month: '2026-11', outputVat: 2_450.01, inputVat: 0 })
    expect(vatInside(105, 5)).toBe(5)
    expect(vatInside(54, 5)).toBe(2.57)
  })
})
