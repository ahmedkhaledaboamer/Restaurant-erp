import type { ReactElement, ReactNode } from 'react'
import { printService } from '@/features/receipts/lib/print-service'
import { formatDateTime } from '@/lib/format'
import i18n from '@/lib/i18n'
import { cn } from '@/lib/utils'

/** A4 document for the browser print dialog (count sheets, purchase orders, statements). */
export function PrintSheet({
  title,
  subtitle,
  meta,
  children,
  footer,
}: {
  title: string
  subtitle?: string
  meta?: { label: string; value: ReactNode }[]
  children: ReactNode
  footer?: ReactNode
}) {
  const lang = i18n.language === 'ar' ? 'ar' : 'en'
  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="bg-white p-2 font-sans text-[11px] text-black"
    >
      <header className="mb-4 flex items-start justify-between gap-6 border-b-2 border-black pb-3">
        <div>
          <div className="text-[10px] uppercase tracking-wide text-neutral-600">
            {i18n.t('app.name')}
          </div>
          <h1 className="text-lg font-bold">{title}</h1>
          {subtitle && <div className="text-neutral-700">{subtitle}</div>}
        </div>
        {meta && (
          <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-end">
            {meta.map((m) => (
              <div key={m.label} className="contents">
                <dt className="text-neutral-600">{m.label}</dt>
                <dd className="font-medium">{m.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>
      {children}
      {footer && <div className="mt-6">{footer}</div>}
      <div className="mt-6 border-t border-neutral-300 pt-2 text-[9px] text-neutral-500">
        {formatDateTime(new Date(), lang)}
      </div>
    </div>
  )
}

/** Plain bordered table for printed documents. */
export function PrintTable({
  head,
  rows,
  foot,
  numeric = [],
}: {
  head: string[]
  rows: ReactNode[][]
  foot?: ReactNode[][]
  /** Column indexes that hold numbers (end-aligned) */
  numeric?: number[]
}) {
  const cell = (i: number) =>
    cn('border border-neutral-300 px-1.5 py-1', numeric.includes(i) && 'num text-end')
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr className="bg-neutral-100">
          {head.map((h, i) => (
            <th key={i} className={cn(cell(i), 'text-start font-semibold')}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, ri) => (
          <tr key={ri} className="break-inside-avoid">
            {r.map((c, i) => (
              <td key={i} className={cell(i)}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      {foot && (
        <tfoot>
          {foot.map((r, ri) => (
            <tr key={ri} className="font-semibold">
              {r.map((c, i) => (
                <td key={i} className={cell(i)}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tfoot>
      )}
    </table>
  )
}

export const printA4 = (content: ReactElement) => printService.print({ content, paper: 'a4' })
