/**
 * VAT: the documents behind output and input VAT, and the tax periods. Output VAT comes from
 * the same sales facts as the ledger; input VAT from supplier invoices (less returns) and
 * expenses with VAT.
 */
import type { Emirate, VatDocument, VatPeriod } from '@/features/vat/schemas/vat.schema'
import type { MockDb } from '../db'
import { addDays, boBranchId, r2 } from './facts'
import { getLedger } from './ledger'

const EMIRATE_WORDS: [Emirate, RegExp][] = [
  ['abuDhabi', /abu ?dhabi|al ain/i],
  ['sharjah', /sharjah/i],
  ['ajman', /ajman/i],
  ['ummAlQuwain', /umm ?al ?quwain/i],
  ['rasAlKhaimah', /ras ?al ?khaimah|rak\b/i],
  ['fujairah', /fujairah/i],
]

/** Emirate of a branch, read from its address (Dubai when nothing else matches). */
export function emirateOf(address: string): Emirate {
  return EMIRATE_WORDS.find(([, re]) => re.test(address))?.[0] ?? 'dubai'
}

export function vatDocuments(
  db: MockDb,
  from: string,
  to: string,
  branchIds: string[] | null,
): VatDocument[] {
  const L = getLedger(db)
  const emirate = new Map(db.branches.map((b) => [b.id, emirateOf(b.address)]))
  const codeOf = new Map(db.branches.map((b) => [b.id, b.code]))
  const inScope = (b: string | null) => !branchIds || (b !== null && branchIds.includes(b))
  const inRange = (d: string) => d >= from && d <= to
  const boBranch = boBranchId(db.bo)
  const supplier = new Map(db.bo.suppliers.map((s) => [s.id, s.nameEn]))
  const docs: VatDocument[] = []
  const em = (b: string | null) => (b ? (emirate.get(b) ?? 'dubai') : 'dubai')

  for (const f of L.facts) {
    if (!inRange(f.date) || !inScope(f.branchId)) continue
    const label = `${codeOf.get(f.branchId) ?? f.branchId} · ${f.date}`
    docs.push({
      id: `sal_${f.branchId}_${f.date}`,
      kind: 'sales',
      date: f.date,
      reference: label,
      counterparty: '',
      branchId: f.branchId,
      emirate: em(f.branchId),
      base: r2(f.total - f.vat),
      vat: r2(f.vat),
    })
    if (f.refunds > 0)
      docs.push({
        id: `rfd_${f.branchId}_${f.date}`,
        kind: 'refund',
        date: f.date,
        reference: label,
        counterparty: '',
        branchId: f.branchId,
        emirate: em(f.branchId),
        base: -r2(f.refunds - f.refundsVat),
        vat: -r2(f.refundsVat),
      })
  }
  if (inScope(boBranch)) {
    for (const inv of db.bo.invoices) {
      const date = inv.invoiceDate.slice(0, 10)
      if (!inRange(date) || date < L.startDate || inv.vat === 0) continue
      docs.push({
        id: inv.id,
        kind: 'purchase',
        date,
        reference: inv.number,
        counterparty: supplier.get(inv.supplierId) ?? '',
        branchId: boBranch,
        emirate: em(boBranch),
        base: inv.subtotal,
        vat: inv.vat,
      })
    }
    for (const r of db.bo.returns) {
      const date = r.date.slice(0, 10)
      if (!inRange(date) || date < L.startDate || r.vat === 0) continue
      docs.push({
        id: r.id,
        kind: 'supplierReturn',
        date,
        reference: r.number,
        counterparty: supplier.get(r.supplierId) ?? '',
        branchId: boBranch,
        emirate: em(boBranch),
        base: -r.subtotal,
        vat: -r.vat,
      })
    }
  }
  for (const e of db.fin.expenses) {
    if (!inRange(e.date) || !inScope(e.branchId) || e.vat === 0) continue
    docs.push({
      id: e.id,
      kind: 'expense',
      date: e.date,
      reference: e.number,
      counterparty: e.vendor,
      branchId: e.branchId,
      emirate: em(e.branchId),
      base: e.amount,
      vat: e.vat,
    })
  }
  return docs.sort((a, b) => b.date.localeCompare(a.date) || a.kind.localeCompare(b.kind))
}

/* ─── Tax periods ───────────────────────────────────────────────────────── */

const monthKey = (year: number, month: number) => {
  const y = year + Math.floor((month - 1) / 12)
  const m = ((((month - 1) % 12) + 12) % 12) + 1
  return `${y}-${String(m).padStart(2, '0')}`
}
const lastDay = (month: string) => addDays(`${addDays(`${month}-28`, 5).slice(0, 7)}-01`, -1)

/** The tax period a date falls in. */
export function periodOf(date: string, periodicity: 'monthly' | 'quarterly', firstMonth: number) {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  if (periodicity === 'monthly') {
    const key = date.slice(0, 7)
    return { key, from: `${key}-01`, to: lastDay(key) }
  }
  const offset = (((month - firstMonth) % 3) + 3) % 3
  const start = monthKey(year, month - offset)
  const end = monthKey(year, month - offset + 2)
  return { key: `${start}_${end}`, from: `${start}-01`, to: lastDay(end) }
}

export function vatPeriods(db: MockDb): VatPeriod[] {
  const { today, startDate } = getLedger(db)
  const { periodicity, firstMonth, filed } = db.fin.vat
  const periods: VatPeriod[] = []
  for (
    let p = periodOf(startDate, periodicity, firstMonth);
    p.from <= today;
    p = periodOf(addDays(p.to, 1), periodicity, firstMonth)
  ) {
    const dueDate = addDays(p.to, 28)
    const filedAt = filed[p.key] ?? null
    periods.push({
      ...p,
      dueDate,
      status: filedAt ? 'filed' : p.to < today ? 'due' : 'open',
      filedAt,
    })
  }
  return periods.reverse()
}
