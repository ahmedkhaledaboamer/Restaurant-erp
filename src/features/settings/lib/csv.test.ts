import { describe, expect, it } from 'vitest'
import { applyMapping, autoMap, parseCsv, toCsv } from './csv'

describe('parseCsv', () => {
  it('reads quoted cells, escaped quotes, CRLF and a BOM', () => {
    const text =
      '\uFEFFcode,name,note\r\n401,"Shawarma, chicken","He said ""hot"""\r\n\r\n402,Hummus,\n'
    expect(parseCsv(text)).toEqual([
      ['code', 'name', 'note'],
      ['401', 'Shawarma, chicken', 'He said "hot"'],
      ['402', 'Hummus', ''],
    ])
  })

  it('keeps line breaks inside quotes and Arabic text', () => {
    expect(parseCsv('a,b\n"line 1\nline 2",فلافل')).toEqual([
      ['a', 'b'],
      ['line 1\nline 2', 'فلافل'],
    ])
  })

  it('detects semicolon-separated files', () => {
    expect(parseCsv('sku;price\nING-1;2,50')).toEqual([
      ['sku', 'price'],
      ['ING-1', '2,50'],
    ])
  })
})

describe('toCsv', () => {
  it('round-trips through parseCsv', () => {
    const rows = [
      ['name', 'note'],
      ['Mixed grill, large', 'say "hi"'],
      ['مشاوي', null],
    ]
    const csv = toCsv(rows)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(parseCsv(csv)).toEqual([
      ['name', 'note'],
      ['Mixed grill, large', 'say "hi"'],
      ['مشاوي', ''],
    ])
  })
})

describe('column mapping', () => {
  it('matches headers by key or alias, each column once', () => {
    const mapping = autoMap(
      ['Item Code', 'Name (EN)', 'name_ar', 'Price AED', 'Extra'],
      [
        { key: 'code', aliases: ['item code'] },
        { key: 'nameEn', aliases: ['name (en)', 'name'] },
        { key: 'nameAr' },
        { key: 'price', aliases: ['price aed'] },
        { key: 'calories' },
      ],
    )
    expect(mapping).toEqual({ code: 0, nameEn: 1, nameAr: 2, price: 3, calories: null })
    expect(applyMapping([['401', ' Falafel ', 'فلافل', '18', 'x']], mapping)).toEqual([
      { code: '401', nameEn: 'Falafel', nameAr: 'فلافل', price: '18' },
    ])
  })
})

describe('validateRows', () => {
  it('flags missing, malformed and duplicate rows', async () => {
    const { DATA_DEFS, validateRows } = await import('./data-entities')
    const checks = validateRows(DATA_DEFS.customers, [
      { phone: '+971501234567', name: 'Aisha', email: '', birthday: '03-14' },
      { phone: '0501234567', name: '', email: 'nope', birthday: '' },
      { phone: '+971501234567', name: 'Aisha again', email: '', birthday: '' },
    ])
    expect(checks[0]!.errors).toEqual({})
    expect(checks[1]!.errors).toEqual({
      phone: 'validation.uaePhone',
      name: 'validation.required',
      email: 'validation.email',
    })
    expect(checks[2]!.errors).toEqual({ phone: 'validation.duplicateInFile' })
  })
})
