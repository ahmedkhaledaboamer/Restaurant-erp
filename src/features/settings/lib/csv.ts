/**
 * Small RFC 4180 CSV reader / writer for the data tools (quoted fields, "" escapes, CRLF, BOM).
 * Excel in the UAE often saves with a BOM and `;` in some locales — both are handled.
 */

/** Parses CSV text into rows of cells. Blank lines are dropped. */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const src = text.replace(/^\uFEFF/, '')
  const sep = delimiter ?? detectDelimiter(src)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += ch
      continue
    }
    if (ch === '"' && cell === '') quoted = true
    else if (ch === sep) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

/** `,` unless the header line has more `;` (European Excel) or tabs. */
function detectDelimiter(text: string) {
  const header = text.slice(0, text.search(/\r?\n|$/))
  const count = (c: string) => header.split(c).length - 1
  const candidates = [',', ';', '\t'] as const
  return candidates.reduce((best, c) => (count(c) > count(best) ? c : best), ',' as string)
}

const needsQuotes = /[",\r\n;]|^\s|\s$/

/** Writes rows as CSV (with a BOM so Excel opens Arabic text correctly). */
export function toCsv(rows: (string | number | boolean | null | undefined)[][]): string {
  const line = (cells: (string | number | boolean | null | undefined)[]) =>
    cells
      .map((v) => {
        const s = v == null ? '' : String(v)
        return needsQuotes.test(s) ? `"${s.replace(/"/g, '""')}"` : s
      })
      .join(',')
  return '\uFEFF' + rows.map(line).join('\r\n') + '\r\n'
}

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '')

/**
 * Pairs each target field with the CSV column whose header matches it or one of its aliases
 * ("Name (EN)" → nameEn). Unmatched fields map to null; a column is used once.
 */
export function autoMap(
  headers: string[],
  fields: { key: string; aliases?: string[] }[],
): Record<string, number | null> {
  const used = new Set<number>()
  const mapping: Record<string, number | null> = {}
  for (const field of fields) {
    const names = [field.key, ...(field.aliases ?? [])].map(normalise)
    const index = headers.findIndex((h, i) => !used.has(i) && names.includes(normalise(h)))
    mapping[field.key] = index >= 0 ? index : null
    if (index >= 0) used.add(index)
  }
  return mapping
}

/** Builds one record per data row from a column mapping (unmapped fields are left out). */
export function applyMapping(
  rows: string[][],
  mapping: Record<string, number | null>,
): Record<string, string>[] {
  return rows.map((cells) => {
    const record: Record<string, string> = {}
    for (const [key, index] of Object.entries(mapping))
      if (index != null) record[key] = (cells[index] ?? '').trim()
    return record
  })
}

/** Saves text as a file download. */
export function downloadText(filename: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
