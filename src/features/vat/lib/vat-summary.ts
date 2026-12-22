import { fromFils, toFils } from '@/features/accounting/lib/journal'
import {
  EMIRATES,
  isOutputDoc,
  type VatBox,
  type VatDocument,
  type VatSummary,
} from '../schemas/vat.schema'

/** Box numbers of the FTA VAT 201 return (standard-rated supplies by emirate are 1a–1g). */
const EMIRATE_BOX: Record<(typeof EMIRATES)[number], string> = {
  abuDhabi: '1a',
  dubai: '1b',
  sharjah: '1c',
  ajman: '1d',
  ummAlQuwain: '1e',
  rasAlKhaimah: '1f',
  fujairah: '1g',
}

type Doc = Pick<VatDocument, 'kind' | 'date' | 'emirate' | 'base' | 'vat'>

/**
 * Output VAT (sales less refunds) against input VAT (purchases and expenses less supplier
 * returns), laid out like the VAT 201 return. Restaurants here have no zero-rated, exempt,
 * reverse-charge or import lines, so those boxes stay at zero.
 */
export function buildVatSummary(
  docs: readonly Doc[],
  period: { from: string; to: string },
  rate: number,
): VatSummary {
  const box = new Map<string, { base: number; vat: number }>()
  const months = new Map<string, { output: number; input: number }>()
  let outBase = 0
  let outVat = 0
  let inBase = 0
  let inVat = 0

  for (const d of docs) {
    const base = toFils(d.base)
    const vat = toFils(d.vat)
    const key = isOutputDoc(d.kind) ? EMIRATE_BOX[d.emirate] : '9'
    const b = box.get(key) ?? { base: 0, vat: 0 }
    box.set(key, { base: b.base + base, vat: b.vat + vat })
    const month = d.date.slice(0, 7)
    const m = months.get(month) ?? { output: 0, input: 0 }
    if (isOutputDoc(d.kind)) {
      outBase += base
      outVat += vat
      m.output += vat
    } else {
      inBase += base
      inVat += vat
      m.input += vat
    }
    months.set(month, m)
  }

  const get = (key: string) => box.get(key) ?? { base: 0, vat: 0 }
  const line = (boxNo: string, key: string, v: { base: number; vat: number }): VatBox => ({
    box: boxNo,
    key,
    base: fromFils(v.base),
    vat: fromFils(v.vat),
  })
  const zero = { base: 0, vat: 0 }
  const boxes: VatBox[] = [
    ...EMIRATES.map((e) => line(EMIRATE_BOX[e], e, get(EMIRATE_BOX[e]))),
    line('2', 'touristRefunds', zero),
    line('3', 'reverseChargeSupplies', zero),
    line('4', 'zeroRated', zero),
    line('5', 'exempt', zero),
    line('6', 'imports', zero),
    line('7', 'importAdjustments', zero),
    line('8', 'totalSupplies', { base: outBase, vat: outVat }),
    line('9', 'standardRatedExpenses', get('9')),
    line('10', 'reverseChargeExpenses', zero),
    line('11', 'totalExpenses', { base: inBase, vat: inVat }),
    line('12', 'totalDue', { base: 0, vat: outVat }),
    line('13', 'totalRecoverable', { base: 0, vat: inVat }),
    line('14', 'netPayable', { base: 0, vat: outVat - inVat }),
  ]

  return {
    period,
    rate,
    outputBase: fromFils(outBase),
    outputVat: fromFils(outVat),
    inputBase: fromFils(inBase),
    inputVat: fromFils(inVat),
    netVat: fromFils(outVat - inVat),
    boxes,
    byMonth: [...months]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, m]) => ({ month, outputVat: fromFils(m.output), inputVat: fromFils(m.input) })),
    documents: docs.length,
  }
}

/** The VAT inside a VAT-inclusive amount: 105 → 5 at 5 %. */
export const vatInside = (gross: number, rate: number) =>
  fromFils(Math.round((toFils(gross) * rate) / (100 + rate)))
