import type { ColumnDef } from '@tanstack/react-table'
import { downloadBlob } from '@/lib/utils'

type Cell = string | number | boolean | null | undefined

export interface ExportColumn<T> {
  id: string
  label: string
  value: (row: T, index: number) => Cell
}

/** Builds exportable columns from TanStack column defs (respects visibility + order). */
export function toExportColumns<T>(
  columns: ColumnDef<T>[],
  visibleOrderedIds: string[],
): ExportColumn<T>[] {
  const byId = new Map(
    columns.map((c) => [c.id ?? ('accessorKey' in c ? String(c.accessorKey) : ''), c]),
  )
  const result: ExportColumn<T>[] = []
  for (const id of visibleOrderedIds) {
    const col = byId.get(id)
    if (!col || col.meta?.fixed) continue
    const label = col.meta?.label ?? (typeof col.header === 'string' ? col.header : id)
    const value = (row: T, index: number): Cell => {
      if (col.meta?.exportValue) return col.meta.exportValue(row)
      if ('accessorFn' in col && col.accessorFn) return col.accessorFn(row, index) as Cell
      if ('accessorKey' in col && col.accessorKey)
        return (row as Record<string, unknown>)[String(col.accessorKey)] as Cell
      return null
    }
    result.push({ id, label, value })
  }
  return result
}

const escapeCsv = (value: Cell) => {
  if (value == null) return ''
  const s = String(value)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function exportCsv<T>(rows: T[], columns: ExportColumn<T>[], fileName: string) {
  const lines = [
    columns.map((c) => escapeCsv(c.label)).join(','),
    ...rows.map((row, i) => columns.map((c) => escapeCsv(c.value(row, i))).join(',')),
  ]
  // BOM so Excel opens UTF-8 (Arabic) correctly
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  downloadBlob(blob, `${fileName}.csv`)
}

export async function exportExcel<T>(
  rows: T[],
  columns: ExportColumn<T>[],
  fileName: string,
  options: { rtl?: boolean; sheetName?: string } = {},
) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const header = columns.map((c) => ({ value: c.label, fontWeight: 'bold' as const }))
  const body = rows.map((row, i) =>
    columns.map((c) => {
      const v = c.value(row, i)
      if (v == null) return null
      if (typeof v === 'number') return { value: v, type: Number }
      if (typeof v === 'boolean') return { value: v, type: Boolean }
      return { value: String(v), type: String }
    }),
  )
  const blob = await writeXlsxFile([header, ...body], {
    sheet: (options.sheetName ?? 'Export').slice(0, 31),
    rightToLeft: options.rtl,
    columns: columns.map((c) => ({ width: Math.min(Math.max(c.label.length + 4, 14), 42) })),
  }).toBlob()
  downloadBlob(blob, `${fileName}.xlsx`)
}
