import type { PayrollRun } from '../schemas/payroll.schema'
import { round2 } from './payroll'

export interface WpsOptions {
  /** MOHRE establishment ID (13 digits) */
  employerId: string
  /** Routing code of the employer's bank / exchange agent (9 digits) */
  routingCode: string
  /** Creation time — injectable for tests */
  now?: Date
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Builds a WPS Salary Information File (SIF): one EDR line per employee, then the SCR control
 * record. Layout follows the common UAE SIF (CSV) structure, but each bank / exchange house
 * publishes its own variant — confirm the format with the paying agent before uploading.
 */
export function buildSif(run: PayrollRun, options: WpsOptions) {
  const now = options.now ?? new Date()
  const [year, month] = run.period.split('-') as [string, string]
  const lastDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate()
  const start = `${run.period}-01`
  const end = `${run.period}-${pad(lastDay)}`
  const lines = run.lines.filter((l) => l.net > 0 && l.iban)
  const edr = lines.map((l, i) => {
    const fixed = round2(
      l.basic +
        l.allowances.housing +
        l.allowances.transport +
        l.allowances.food +
        l.allowances.other -
        l.totalDeductions,
    )
    const variable = round2(l.net - Math.max(0, fixed))
    return [
      'EDR',
      // Labour card / person ID placeholder (from the employee file in a real system)
      String(10_000_000_000_000 + i + Number(l.employeeCode.replace(/\D/g, '') || 0)).slice(-14),
      l.iban.slice(4, 7).padStart(9, '0'),
      l.iban,
      start,
      end,
      String(lastDay - l.absentDays),
      Math.max(0, fixed).toFixed(2),
      Math.max(0, variable).toFixed(2),
      String(l.absentDays),
    ].join(',')
  })
  const total = round2(lines.reduce((s, l) => s + l.net, 0))
  const scr = [
    'SCR',
    options.employerId,
    options.routingCode,
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    `${pad(now.getHours())}${pad(now.getMinutes())}`,
    `${month}${year}`,
    String(edr.length),
    total.toFixed(2),
    'AED',
    run.number,
  ].join(',')
  return {
    content: [...edr, scr].join('\r\n'),
    fileName: `${options.employerId}${now.getFullYear() % 100}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.SIF`,
    employees: edr.length,
    total,
    skipped: run.lines.length - lines.length,
  }
}

export function downloadText(content: string, fileName: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
