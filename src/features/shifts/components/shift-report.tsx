import { AlertTriangle, CheckCircle2, TrendingUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { POS_ORDER_TYPES } from '@/features/orders/schemas/order.schema'
import { paperStyle, Row, Rule } from '@/features/receipts/components/receipt'
import { receiptText, type ReceiptLanguage } from '@/features/receipts/lib/receipt-text'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import type { ShiftReport } from '../schemas/shift.schema'

/** Shortage (red), over (amber) or balanced (green) — always with an icon and a word. */
export function DifferenceBadge({ difference }: { difference: number | null }) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  if (difference == null) return null
  if (difference === 0)
    return (
      <Badge variant="success">
        <CheckCircle2 />
        {t('shifts.report.balanced')}
      </Badge>
    )
  return (
    <Badge variant={difference < 0 ? 'destructive' : 'warning'} data-testid="difference-badge">
      {difference < 0 ? <AlertTriangle /> : <TrendingUp />}
      {t(difference < 0 ? 'shifts.report.short' : 'shifts.report.over', {
        amount: currency(Math.abs(difference)),
      })}
    </Badge>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="p-4">
      <h3 className="mb-3 text-sm font-semibold text-muted-foreground">{title}</h3>
      <dl className="space-y-2 text-sm">{children}</dl>
    </Card>
  )
}

function Line({
  label,
  value,
  strong,
  tone,
}: {
  label: ReactNode
  value: ReactNode
  strong?: boolean
  tone?: 'bad' | 'warn' | 'good'
}) {
  return (
    <div className={cn('flex items-center justify-between gap-3', strong && 'font-semibold')}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'tabular-nums',
          tone === 'bad' && 'text-destructive',
          tone === 'warn' && 'text-warning',
          tone === 'good' && 'text-success',
        )}
      >
        {value}
      </dd>
    </div>
  )
}

/** X / Z report on screen. */
export function ShiftReportView({ report }: { report: ShiftReport }) {
  const { t } = useTranslation()
  const { currency, number, dateTime } = useLocale()
  const { shift, cash } = report
  const diff = cash.difference

  return (
    <div className="space-y-4" data-testid="shift-report">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={report.kind === 'Z' ? 'brand' : 'info'} className="text-sm">
          {t(`shifts.report.kind.${report.kind}`)}
        </Badge>
        <span className="font-semibold">{shift.number}</span>
        <span className="text-sm text-muted-foreground">
          {shift.cashier.name} · {dateTime(shift.openedAt)}
          {shift.closedAt ? ` → ${dateTime(shift.closedAt)}` : ''}
        </span>
        <DifferenceBadge difference={diff} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['shifts.report.orders', number(report.ordersCount)],
          ['shifts.report.grossSales', currency(report.grossSales)],
          ['shifts.report.collected', currency(report.collected)],
          ['shifts.report.averageTicket', currency(report.averageTicket)],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-xs text-muted-foreground">{t(label!)}</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Section title={t('shifts.report.byMethod')}>
          {(['cash', 'card', 'online'] as const).map((m) => (
            <Line key={m} label={t(`ops.method.${m}`)} value={currency(report.byMethod[m])} />
          ))}
          <Line label={t('shifts.report.total')} value={currency(report.collected)} strong />
        </Section>
        <Section title={t('shifts.report.byType')}>
          {POS_ORDER_TYPES.map((type) => (
            <Line
              key={type}
              label={`${t(`ops.type.${type}`)} (${report.byType[type].count})`}
              value={currency(report.byType[type].amount)}
            />
          ))}
        </Section>
        <Section title={t('shifts.report.adjustments')}>
          <Line label={t('shifts.report.discounts')} value={currency(report.discounts)} />
          <Line
            label={`${t('shifts.report.voids')} (${report.voids.count})`}
            value={currency(report.voids.amount)}
          />
          <Line
            label={`${t('shifts.report.refunds')} (${report.refunds.count})`}
            value={currency(report.refunds.amount)}
          />
          <Line label={t('shifts.report.cancelled')} value={number(report.cancelled.count)} />
          <Line label={t('shifts.report.tips')} value={currency(report.tips.total)} />
          <Line label={t('shifts.report.serviceCharge')} value={currency(report.serviceCharge)} />
          <Line label={t('shifts.report.vat')} value={currency(report.vat)} />
        </Section>
      </div>

      <Section title={t('shifts.report.drawer')}>
        <Line label={t('shifts.report.opening')} value={currency(cash.opening)} />
        <Line label={t('shifts.report.cashSales')} value={`+ ${currency(cash.sales)}`} />
        <Line label={t('shifts.report.cashTips')} value={`+ ${currency(cash.tips)}`} />
        <Line label={t('shifts.report.cashIn')} value={`+ ${currency(cash.cashIn)}`} />
        <Line label={t('shifts.report.cashRefunds')} value={`− ${currency(cash.refunds)}`} />
        <Line label={t('shifts.report.cashOut')} value={`− ${currency(cash.cashOut)}`} />
        <Line label={t('shifts.report.expected')} value={currency(cash.expected)} strong />
        {cash.counted != null && (
          <>
            <Line label={t('shifts.report.counted')} value={currency(cash.counted)} strong />
            <Line
              label={t('shifts.report.difference')}
              value={`${diff! > 0 ? '+' : ''}${currency(diff!)}`}
              strong
              tone={diff! < 0 ? 'bad' : diff! > 0 ? 'warn' : 'good'}
            />
          </>
        )}
      </Section>
    </div>
  )
}

/** X / Z report on 80 mm paper. */
export function ShiftReportPaper({
  report,
  language,
}: {
  report: ShiftReport
  language: ReceiptLanguage
}) {
  const L = receiptText(language)
  const { shift, cash } = report
  return (
    <div dir={L.dir} style={paperStyle}>
      <div style={{ textAlign: 'center', fontSize: 16, fontWeight: 800 }}>
        {L.label(`shifts.report.kind.${report.kind}`)}
      </div>
      <div style={{ textAlign: 'center' }}>
        {shift.number} · {shift.cashier.name}
      </div>
      <Rule />
      <Row label={L.label('shifts.report.opened')} value={L.dateTime(shift.openedAt)} />
      {shift.closedAt && (
        <Row label={L.label('shifts.report.closed')} value={L.dateTime(shift.closedAt)} />
      )}
      <Row label={L.label('shifts.report.printed')} value={L.dateTime(report.generatedAt)} />
      <Rule />
      <Row label={L.label('shifts.report.orders')} value={report.ordersCount} />
      <Row label={L.label('shifts.report.guests')} value={report.guests} />
      <Row label={L.label('shifts.report.grossSales')} value={L.money(report.grossSales)} />
      <Row label={L.label('shifts.report.discounts')} value={L.money(report.discounts)} />
      <Row label={L.label('shifts.report.serviceCharge')} value={L.money(report.serviceCharge)} />
      <Row label={L.label('shifts.report.deliveryFees')} value={L.money(report.deliveryFees)} />
      <Row label={L.label('shifts.report.vat')} value={L.money(report.vat)} />
      <Row label={L.label('shifts.report.collected')} value={L.money(report.collected)} bold />
      <Rule />
      <div style={{ fontWeight: 700 }}>{L.label('shifts.report.byMethod')}</div>
      {(['cash', 'card', 'online'] as const).map((m) => (
        <Row key={m} label={L.label(`ops.method.${m}`)} value={L.money(report.byMethod[m])} />
      ))}
      <Rule />
      <div style={{ fontWeight: 700 }}>{L.label('shifts.report.byType')}</div>
      {POS_ORDER_TYPES.map((type) => (
        <Row
          key={type}
          label={`${L.label(`ops.type.${type}`)} (${report.byType[type].count})`}
          value={L.money(report.byType[type].amount)}
        />
      ))}
      <Rule />
      <Row
        label={`${L.label('shifts.report.voids')} (${report.voids.count})`}
        value={L.money(report.voids.amount)}
      />
      <Row
        label={`${L.label('shifts.report.refunds')} (${report.refunds.count})`}
        value={L.money(report.refunds.amount)}
      />
      <Row label={L.label('shifts.report.cancelled')} value={report.cancelled.count} />
      <Row label={L.label('shifts.report.tips')} value={L.money(report.tips.total)} />
      <Rule />
      <div style={{ fontWeight: 700 }}>{L.label('shifts.report.drawer')}</div>
      <Row label={L.label('shifts.report.opening')} value={L.money(cash.opening)} />
      <Row label={L.label('shifts.report.cashSales')} value={L.money(cash.sales)} />
      <Row label={L.label('shifts.report.cashTips')} value={L.money(cash.tips)} />
      <Row label={L.label('shifts.report.cashIn')} value={L.money(cash.cashIn)} />
      <Row label={L.label('shifts.report.cashRefunds')} value={`−${L.money(cash.refunds)}`} />
      <Row label={L.label('shifts.report.cashOut')} value={`−${L.money(cash.cashOut)}`} />
      <Row label={L.label('shifts.report.expected')} value={L.money(cash.expected)} bold />
      {cash.counted != null && (
        <>
          <Row label={L.label('shifts.report.counted')} value={L.money(cash.counted)} bold />
          <Row
            label={L.label(
              cash.difference! < 0
                ? 'shifts.report.shortLabel'
                : cash.difference! > 0
                  ? 'shifts.report.overLabel'
                  : 'shifts.report.difference',
            )}
            value={L.money(cash.difference!)}
            bold
            big
          />
        </>
      )}
      {shift.approvedBy && (
        <Row label={L.label('shifts.report.approvedBy')} value={shift.approvedBy.name} />
      )}
      <Rule />
      <div
        style={{ marginTop: 24, display: 'flex', justifyContent: 'space-between', fontSize: 11 }}
      >
        <span>{L.label('shifts.report.cashierSignature')}</span>
        <span>{L.label('shifts.report.managerSignature')}</span>
      </div>
    </div>
  )
}
