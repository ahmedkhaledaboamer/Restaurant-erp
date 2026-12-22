import { z } from 'zod'

export const EMIRATES = [
  'abuDhabi',
  'dubai',
  'sharjah',
  'ajman',
  'ummAlQuwain',
  'rasAlKhaimah',
  'fujairah',
] as const
export type Emirate = (typeof EMIRATES)[number]

export const VAT_PERIODICITY = ['monthly', 'quarterly'] as const
export type VatPeriodicity = (typeof VAT_PERIODICITY)[number]

export const vatSettingsSchema = z.object({
  trn: z
    .string()
    .trim()
    .regex(/^\d{15}$/, 'validation.trn'),
  rate: z.coerce.number().min(0, 'validation.min0').max(100, 'validation.max100'),
  periodicity: z.enum(VAT_PERIODICITY),
  /** First month of the first tax period (1–12); quarters run from it */
  firstMonth: z.coerce.number().int().min(1).max(12),
})
export type VatSettingsValues = z.input<typeof vatSettingsSchema>
export interface VatSettings extends z.output<typeof vatSettingsSchema> {
  pricesIncludeVat: boolean
}

export interface VatPeriod {
  /** e.g. 2026-10 (monthly) or 2026-10_2026-12 (quarterly) */
  key: string
  from: string
  to: string
  /** Return due 28 days after the period ends */
  dueDate: string
  status: 'open' | 'due' | 'filed'
  filedAt: string | null
}

export const VAT_DOC_KINDS = ['sales', 'refund', 'purchase', 'supplierReturn', 'expense'] as const
export type VatDocKind = (typeof VAT_DOC_KINDS)[number]
export const isOutputDoc = (kind: VatDocKind) => kind === 'sales' || kind === 'refund'

/** One document behind the VAT figures (signed: refunds and returns are negative). */
export interface VatDocument {
  id: string
  kind: VatDocKind
  date: string
  reference: string
  counterparty: string
  branchId: string | null
  emirate: Emirate
  base: number
  vat: number
}

export interface VatBox {
  /** FTA VAT 201 box number, e.g. "1b" */
  box: string
  key: string
  base: number
  vat: number
}

export interface VatSummary {
  period: { from: string; to: string }
  rate: number
  outputBase: number
  outputVat: number
  inputBase: number
  inputVat: number
  /** Positive: payable to the FTA; negative: refundable */
  netVat: number
  boxes: VatBox[]
  byMonth: { month: string; outputVat: number; inputVat: number }[]
  documents: number
}
