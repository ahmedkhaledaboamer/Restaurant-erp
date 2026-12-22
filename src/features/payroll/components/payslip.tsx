import type { PayrollLine, PayrollRun } from '../schemas/payroll.schema'

type Lang = 'en' | 'ar'

const L = {
  en: {
    title: 'Payslip',
    period: 'Pay period',
    employee: 'Employee',
    code: 'Employee no.',
    job: 'Position',
    iban: 'IBAN',
    earnings: 'Earnings',
    deductions: 'Deductions',
    basic: 'Basic salary',
    housing: 'Housing allowance',
    transport: 'Transport allowance',
    food: 'Food allowance',
    otherAllowance: 'Other allowance',
    overtime: 'Overtime',
    tips: 'Tips share',
    absence: 'Absence',
    late: 'Late arrival',
    advance: 'Advance / loan instalment',
    penalty: 'Penalty',
    otherDeduction: 'Other deduction',
    gross: 'Gross pay',
    totalDeductions: 'Total deductions',
    net: 'Net pay',
    paidOn: 'Paid on',
    paidFrom: 'Paid via',
    bank: 'Bank transfer (WPS)',
    cash: 'Cash',
    note: 'Note',
    footer: 'This payslip is computer generated and does not require a signature.',
  },
  ar: {
    title: 'قسيمة راتب',
    period: 'فترة الراتب',
    employee: 'الموظف',
    code: 'الرقم الوظيفي',
    job: 'الوظيفة',
    iban: 'الآيبان',
    earnings: 'المستحقات',
    deductions: 'الاستقطاعات',
    basic: 'الراتب الأساسي',
    housing: 'بدل السكن',
    transport: 'بدل المواصلات',
    food: 'بدل الطعام',
    otherAllowance: 'بدلات أخرى',
    overtime: 'العمل الإضافي',
    tips: 'حصة الإكراميات',
    absence: 'الغياب',
    late: 'التأخير',
    advance: 'قسط سلفة / قرض',
    penalty: 'جزاء',
    otherDeduction: 'استقطاع آخر',
    gross: 'إجمالي المستحقات',
    totalDeductions: 'إجمالي الاستقطاعات',
    net: 'صافي الراتب',
    paidOn: 'تاريخ الدفع',
    paidFrom: 'طريقة الدفع',
    bank: 'تحويل بنكي (WPS)',
    cash: 'نقدًا',
    note: 'ملاحظة',
    footer: 'هذه القسيمة صادرة إلكترونيًا ولا تحتاج إلى توقيع.',
  },
}

const money = (n: number, lang: Lang) =>
  new Intl.NumberFormat(lang === 'ar' ? 'ar-AE' : 'en-AE', {
    style: 'currency',
    currency: 'AED',
    minimumFractionDigits: 2,
  }).format(n)

const cell = { padding: '4px 6px', borderBottom: '1px solid #e5e5e5' } as const

/** A4 payslip (English or Arabic) — printed one per page with `.print-break`. */
export function Payslip({
  run,
  line,
  lang,
  company,
  jobTitle,
}: {
  run: PayrollRun
  line: PayrollLine
  lang: Lang
  company: string
  jobTitle: string
}) {
  const l = L[lang]
  const period = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE' : 'en-AE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${run.period}-01T00:00:00Z`))
  const earnings: [string, number][] = [
    [l.basic, line.basic],
    [l.housing, line.allowances.housing],
    [l.transport, line.allowances.transport],
    [l.food, line.allowances.food],
    [l.otherAllowance, line.allowances.other],
    [l.overtime, line.overtime],
    [l.tips, line.tips],
  ]
  const deductions: [string, number][] = [
    [l.absence, line.deductions.absence],
    [l.late, line.deductions.late],
    [l.advance, line.deductions.advance],
    [l.penalty, line.deductions.penalty],
    [l.otherDeduction, line.deductions.other],
  ]
  return (
    <section
      className="print-break"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      style={{
        fontFamily: 'system-ui, "Segoe UI", Tahoma, sans-serif',
        fontSize: 12,
        color: '#111',
      }}
    >
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          borderBottom: '2px solid #4c1d95',
          paddingBottom: 8,
          marginBottom: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#4c1d95' }}>{company}</div>
          <div>{l.title}</div>
        </div>
        <div style={{ textAlign: lang === 'ar' ? 'left' : 'right' }}>
          <div>
            {l.period}: <b>{period}</b>
          </div>
          <div>{run.number}</div>
        </div>
      </header>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12 }}>
        <tbody>
          <tr>
            <td style={cell}>{l.employee}</td>
            <td style={{ ...cell, fontWeight: 600 }}>{line.employeeName}</td>
            <td style={cell}>{l.code}</td>
            <td style={cell}>{line.employeeCode}</td>
          </tr>
          <tr>
            <td style={cell}>{l.job}</td>
            <td style={cell}>{jobTitle}</td>
            <td style={cell}>{l.iban}</td>
            <td style={cell} dir="ltr">
              {line.iban || '—'}
            </td>
          </tr>
        </tbody>
      </table>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {[
          [l.earnings, earnings, l.gross, line.gross],
          [l.deductions, deductions, l.totalDeductions, line.totalDeductions],
        ].map(([title, rows, totalLabel, total]) => (
          <table key={String(title)} style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th colSpan={2} style={{ ...cell, textAlign: 'start', background: '#f3f0ff' }}>
                  {String(title)}
                </th>
              </tr>
            </thead>
            <tbody>
              {(rows as [string, number][])
                .filter(([, v]) => v !== 0)
                .map(([label, value]) => (
                  <tr key={label}>
                    <td style={cell}>{label}</td>
                    <td style={{ ...cell, textAlign: 'end' }}>{money(value, lang)}</td>
                  </tr>
                ))}
              <tr>
                <td style={{ ...cell, fontWeight: 700 }}>{String(totalLabel)}</td>
                <td style={{ ...cell, textAlign: 'end', fontWeight: 700 }}>
                  {money(Number(total), lang)}
                </td>
              </tr>
            </tbody>
          </table>
        ))}
      </div>
      <div
        style={{
          marginTop: 16,
          padding: 10,
          background: '#4c1d95',
          color: '#fff',
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 15,
          fontWeight: 700,
        }}
      >
        <span>{l.net}</span>
        <span>{money(line.net, lang)}</span>
      </div>
      {run.paidAt && (
        <p style={{ marginTop: 8 }}>
          {l.paidOn}:{' '}
          {new Date(run.paidAt).toLocaleDateString(lang === 'ar' ? 'ar-AE' : 'en-GB', {
            timeZone: 'Asia/Dubai',
          })}{' '}
          · {l.paidFrom}: {run.paidFrom === 'cash' ? l.cash : l.bank}
        </p>
      )}
      {line.note && (
        <p style={{ marginTop: 4 }}>
          {l.note}: {line.note}
        </p>
      )}
      <p style={{ marginTop: 24, fontSize: 10, color: '#666' }}>{l.footer}</p>
    </section>
  )
}
