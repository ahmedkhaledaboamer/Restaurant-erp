import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import {
  Banknote,
  Check,
  ChefHat,
  Copy,
  MessageCircle,
  Printer,
  ReceiptText,
  Send,
  Users,
  UsersRound,
  WalletCards,
} from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useAppSelector } from '@/app/hooks'
import { PrintSheet, PrintTable, printA4 } from '@/components/back-office/print-sheet'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { todayIso } from '@/features/accounting/components/finance-ui'
import {
  useHourlySales,
  useItemPerformance,
  useKpis,
  useSalesMix,
} from '@/features/dashboard/api/use-analytics'
import { PeriodFilters } from '@/features/dashboard/components/period-filters'
import { shiftDays } from '@/features/dashboard/lib/dashboard'
import { usePermission } from '@/hooks/use-permission'
import { opsApi } from '@/services/api'
import { wasteApi } from '@/services/api/endpoints/back-office'
import { reviewsApi } from '@/services/api/endpoints/people'
import { peopleFeeds } from '../api/people-adapters'
import { buildEndOfDay, type EodSummary, eodShareText, type EodTextFormat } from '../lib/end-of-day'
import { type ReportFormatter, useReportCtx } from './use-report-ctx'

const routeApi = getRouteApi('/_app/reports/end-of-day')
const PHONE = /^\+?[0-9 ]{8,16}$/
const pad = (h: number) => `${String(h).padStart(2, '0')}:00`
const dubaiDay = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date(iso))

/** The day's numbers for the manager on duty, shareable on WhatsApp (demo) and printable. */
export function EndOfDayPage() {
  const x = useReportCtx()
  const { t } = x
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const today = todayIso()
  const date = search.date && search.date <= today ? search.date : today
  const branchId = useAppSelector((s) => s.ui.activeBranchId)
  const day = { from: date, to: date, branchId, compare: 'none' as const }
  const lastWeek = shiftDays(date, -7)

  const canExport = usePermission('reports.export')
  const canShifts = usePermission('pos.view')
  const canWaste = usePermission('inventory.view')
  const canReservations = usePermission('reservations.view')
  const canReviews = usePermission('customers.view')

  const kpis = useKpis(day)
  const previous = useKpis({ ...day, from: lastWeek, to: lastWeek })
  const mix = useSalesMix(day)
  const items = useItemPerformance(day)
  const hourly = useHourlySales(day)
  const shifts = useQuery({
    queryKey: ['eod', 'shifts', date, branchId],
    queryFn: ({ signal }) =>
      opsApi
        .shifts(branchId, signal)
        .then((list) => list.filter((s) => dubaiDay(s.openedAt) === date)),
    enabled: canShifts,
  })
  const waste = useQuery({
    queryKey: ['eod', 'waste', date],
    queryFn: () => wasteApi.report(date, date),
    enabled: canWaste,
  })
  const reservations = useQuery({
    queryKey: ['eod', 'reservations', date, branchId],
    queryFn: () => peopleFeeds.reservations({ from: date, to: date, branchId }),
    enabled: canReservations,
  })
  const reviews = useQuery({
    queryKey: ['eod', 'reviews', date, branchId],
    queryFn: () => reviewsApi.summary({ from: date, to: date, branchId }),
    enabled: canReviews,
  })

  const core = [kpis, mix, items, hourly]
  const optional = [
    canShifts && shifts,
    canWaste && waste,
    canReservations && reservations,
    canReviews && reviews,
  ].filter((q): q is Exclude<typeof q, false> => Boolean(q))
  const loading = core.some((q) => q.isPending) || optional.some((q) => q.isPending)
  const failed = core.find((q) => q.isError)

  const summary = useMemo<EodSummary | null>(() => {
    if (loading || failed || !kpis.data || !mix.data || !items.data || !hourly.data) return null
    const k = kpis.data.current
    return buildEndOfDay({
      date,
      sales: {
        netSales: k.netSales,
        grossSales: k.grossSales,
        discounts: k.discounts,
        refunds: k.refunds,
        voids: k.voids,
        vat: k.vat,
        tips: k.tips,
        orders: k.orders,
        guests: k.guests,
        averageTicket: k.averageTicket,
        foodCostPct: k.foodCostPct,
        labourCostPct: k.labourCostPct,
      },
      previous: previous.data?.current ?? null,
      channels: mix.data.channels.map((c) => ({ key: c.type, netSales: c.netSales })),
      payments: mix.data.payments.map((p) => ({ key: p.method, amount: p.amount })),
      items: items.data.items.map((i) => ({
        name: x.f.pick(i.nameEn, i.nameAr),
        qty: i.qty,
        netSales: i.netSales,
      })),
      hourly: hourly.data.byHour,
      shifts: shifts.data?.map((s) => ({ status: s.status, difference: s.difference })) ?? null,
      waste: waste.data?.totalCost ?? null,
      reservations: reservations.data ?? null,
      reviews: reviews.data ? { average: reviews.data.average, count: reviews.data.count } : null,
    })
  }, [
    loading,
    failed,
    date,
    kpis.data,
    previous.data,
    mix.data,
    items.data,
    hourly.data,
    shifts.data,
    waste.data,
    reservations.data,
    reviews.data,
    x,
  ])

  const [shareOpen, setShareOpen] = useState(false)
  const branchLabel = x.branchName(branchId)
  const text = summary ? eodShareText(summary, branchLabel, textFormat(x)) : ''

  return (
    <>
      <PageHeader
        title={t('rep.eod.title')}
        description={t('rep.eod.description')}
        breadcrumbs={[{ label: t('rep.title'), to: '/reports' }, { label: t('rep.eod.title') }]}
        actions={
          <div className="flex flex-wrap gap-2">
            {canExport && (
              <Button
                variant="outline"
                disabled={!summary}
                onClick={() => summary && printEod(summary, branchLabel, x)}
              >
                <Printer className="size-4" aria-hidden />
                {t('rep.viewer.print')}
              </Button>
            )}
            <Button disabled={!summary} onClick={() => setShareOpen(true)}>
              <MessageCircle className="size-4" aria-hidden />
              {t('rep.eod.share')}
            </Button>
          </div>
        }
      />

      <PeriodFilters
        mode="day"
        preset="custom"
        period={{ from: date, to: date }}
        today={today}
        onChange={(p) =>
          void navigate({ search: { date: p.from === today ? undefined : p.from }, replace: true })
        }
      />

      {failed ? (
        <Card>
          <ErrorState error={failed.error} onRetry={() => core.forEach((q) => void q.refetch())} />
        </Card>
      ) : !summary ? (
        <div className="space-y-6" aria-busy>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-72" />
        </div>
      ) : (
        <EodBody s={summary} x={x} />
      )}

      {summary && <ShareDialog open={shareOpen} onOpenChange={setShareOpen} text={text} x={x} />}
    </>
  )
}

function EodBody({ s, x }: { s: EodSummary; x: ReportFormatter }) {
  const { t, f } = x
  const vs = t('rep.eod.vsLastWeek')
  const round = (n: number | null) => (n === null ? undefined : Math.round(n * 10) / 10)
  if (s.sales.orders === 0)
    return (
      <Card>
        <EmptyState
          icon={ReceiptText}
          title={t('rep.eod.noSales')}
          description={t('rep.eod.noSalesHint')}
        />
      </Card>
    )
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('rep.kpi.netSales')}
          value={f.money(s.sales.netSales)}
          icon={Banknote}
          delta={round(s.change)}
          deltaLabel={vs}
        />
        <StatCard
          label={t('rep.kpi.orders')}
          value={f.num(s.sales.orders, 0)}
          icon={ReceiptText}
          delta={round(s.ordersChange)}
          deltaLabel={vs}
        />
        <StatCard label={t('rep.kpi.guests')} value={f.num(s.sales.guests, 0)} icon={Users} />
        <StatCard
          label={t('rep.kpi.averageTicket')}
          value={f.money(s.sales.averageTicket)}
          icon={WalletCards}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-3">
        <Section title={t('rep.eod.adjustments')}>
          <Figures
            rows={[
              [t('rep.col.grossSales'), f.money(s.sales.grossSales)],
              [t('rep.col.discounts'), f.money(s.sales.discounts)],
              [t('rep.col.refunds'), f.money(s.sales.refunds)],
              [t('rep.col.voids'), f.money(s.sales.voids)],
              [t('rep.col.vat'), f.money(s.sales.vat)],
              [t('rep.col.tips'), f.money(s.sales.tips)],
            ]}
          />
        </Section>
        <Section title={t('rep.eod.costs')}>
          <Figures
            rows={[
              [
                <span key="f" className="flex items-center gap-1.5">
                  <ChefHat className="size-4 text-muted-foreground" aria-hidden />
                  {t('rep.kpi.foodCost')}
                </span>,
                f.pct(s.sales.foodCostPct),
              ],
              [
                <span key="l" className="flex items-center gap-1.5">
                  <UsersRound className="size-4 text-muted-foreground" aria-hidden />
                  {t('rep.kpi.labourPct')}
                </span>,
                f.pct(s.sales.labourCostPct),
              ],
              [
                t('rep.eod.peakHour'),
                s.peakHour ? `${pad(s.peakHour.hour)} · ${f.money(s.peakHour.netSales)}` : '—',
              ],
            ]}
          />
        </Section>
        <Section title={t('rep.eod.operations')}>
          <Figures
            rows={[
              ...(s.cash
                ? [
                    [
                      t('rep.eod.cashUp'),
                      s.cash.closed === 0
                        ? t('rep.eod.noClosedShifts')
                        : Math.abs(s.cash.difference) < 0.005
                          ? t('rep.eod.balanced')
                          : f.money(s.cash.difference),
                    ] as [ReactNode, ReactNode],
                    [t('rep.eod.openShifts'), f.num(s.cash.open, 0)] as [ReactNode, ReactNode],
                  ]
                : []),
              ...(s.waste !== null
                ? [[t('rep.kpi.wasteCost'), f.money(s.waste)] as [ReactNode, ReactNode]]
                : []),
              ...(s.reservations
                ? [
                    [
                      t('rep.kpi.bookings'),
                      `${f.num(s.reservations.bookings, 0)} · ${t('rep.eod.covers', { count: s.reservations.covers })}`,
                    ] as [ReactNode, ReactNode],
                    [t('rep.kpi.noShows'), f.num(s.reservations.noShows, 0)] as [
                      ReactNode,
                      ReactNode,
                    ],
                  ]
                : []),
              ...(s.reviews
                ? [
                    [
                      t('rep.kpi.averageRating'),
                      `${f.num(s.reviews.average, 1)} ★ · ${t('rep.eod.reviewsCount', { count: s.reviews.count })}`,
                    ] as [ReactNode, ReactNode],
                  ]
                : []),
            ]}
          />
        </Section>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-3">
        <Section title={t('rep.eod.channels')}>
          <Shares rows={s.channels} label={(k) => t(`ops.type.${k}`)} x={x} />
        </Section>
        <Section title={t('rep.eod.payments')}>
          <Shares
            rows={s.payments}
            label={(k) => (k === 'aggregator' ? t('ops.type.aggregator') : t(`ops.method.${k}`))}
            x={x}
          />
        </Section>
        <Section title={t('rep.eod.topItems')}>
          <ol className="space-y-2 text-sm">
            {s.topItems.map((i, n) => (
              <li key={i.name} className="flex items-baseline gap-2">
                <span className="num w-5 shrink-0 text-muted-foreground">{n + 1}.</span>
                <span className="min-w-0 flex-1 truncate">{i.name}</span>
                <span className="num shrink-0 text-muted-foreground">× {f.num(i.qty, 0)}</span>
                <span className="num w-24 shrink-0 text-end font-medium">
                  {f.money(i.netSales)}
                </span>
              </li>
            ))}
          </ol>
        </Section>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="p-5">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </Card>
  )
}

function Figures({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="space-y-2 text-sm">
      {rows.map(([label, value], i) => (
        <div key={i} className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="num text-end font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Shares({
  rows,
  label,
  x,
}: {
  rows: EodSummary['channels']
  label: (key: string) => string
  x: ReportFormatter
}) {
  return (
    <ul className="space-y-3 text-sm">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <span>{label(r.key)}</span>
            <span className="num font-medium">
              {x.f.money(r.value)}{' '}
              <span className="text-muted-foreground">· {x.f.pct(r.share, 0)}</span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className="h-full rounded-full bg-primary" style={{ width: `${r.share ?? 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function textFormat(x: ReportFormatter): EodTextFormat {
  return {
    label: (key, vars) => x.t(`rep.eod.text.${key}`, vars),
    channel: (k) => x.t(`ops.type.${k}`),
    payment: (k) => (k === 'aggregator' ? x.t('ops.type.aggregator') : x.t(`ops.method.${k}`)),
    money: x.f.money,
    num: (n) => x.f.num(n, 1),
    pct: (n) => x.f.pct(n),
    signedPct: (n) => `${x.f.signed(n, 1)}%`,
    date: x.f.date,
    hour: pad,
  }
}

function printEod(s: EodSummary, branch: string, x: ReportFormatter) {
  const { t, f } = x
  void printA4(
    <PrintSheet
      title={t('rep.eod.title')}
      subtitle={branch}
      meta={[{ label: t('rep.viewer.period'), value: f.date(s.date) }]}
    >
      <PrintTable
        head={[t('rep.eod.figure'), t('rep.eod.value')]}
        numeric={[1]}
        rows={[
          [t('rep.kpi.netSales'), f.money(s.sales.netSales)],
          [t('rep.kpi.orders'), f.num(s.sales.orders, 0)],
          [t('rep.kpi.guests'), f.num(s.sales.guests, 0)],
          [t('rep.kpi.averageTicket'), f.money(s.sales.averageTicket)],
          [t('rep.col.grossSales'), f.money(s.sales.grossSales)],
          [t('rep.col.discounts'), f.money(s.sales.discounts)],
          [t('rep.col.refunds'), f.money(s.sales.refunds)],
          [t('rep.col.voids'), f.money(s.sales.voids)],
          [t('rep.col.vat'), f.money(s.sales.vat)],
          [t('rep.kpi.foodCost'), f.pct(s.sales.foodCostPct)],
          [t('rep.kpi.labourPct'), f.pct(s.sales.labourCostPct)],
          ...(s.cash ? [[t('rep.eod.cashUp'), f.money(s.cash.difference)]] : []),
          ...(s.waste !== null ? [[t('rep.kpi.wasteCost'), f.money(s.waste)]] : []),
        ]}
      />
      <div className="mt-4 grid grid-cols-2 gap-4">
        <PrintTable
          head={[t('rep.eod.channels'), t('rep.col.netSales')]}
          numeric={[1]}
          rows={s.channels.map((c) => [t(`ops.type.${c.key}`), f.money(c.value)])}
        />
        <PrintTable
          head={[t('rep.eod.topItems'), t('rep.col.netSales')]}
          numeric={[1]}
          rows={s.topItems.map((i) => [`${i.name} × ${f.num(i.qty, 0)}`, f.money(i.netSales)])}
        />
      </div>
    </PrintSheet>,
  )
}

/* ─── WhatsApp share (demo: nothing leaves the browser) ─────────────────── */

function ShareDialog({
  open,
  onOpenChange,
  text,
  x,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  text: string
  x: ReportFormatter
}) {
  const { t } = x
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success(t('rep.eod.copied'))
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(t('rep.eod.copyFailed'))
    }
  }
  const send = () => {
    if (!PHONE.test(phone.trim())) return setError(t('rep.schedule.badPhone'))
    toast.success(t('rep.eod.sentDemo', { phone: phone.trim() }), {
      description: t('rep.eod.demoNote'),
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('rep.eod.shareTitle')}</DialogTitle>
          <DialogDescription>{t('rep.eod.shareHint')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-xl bg-success/10 p-3">
            <pre
              className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-card p-3 font-sans text-sm shadow-sm"
              aria-label={t('rep.eod.preview')}
              tabIndex={0}
            >
              {text}
            </pre>
          </div>
          <div className="space-y-2">
            <Label htmlFor="eod-phone">{t('rep.eod.phone')}</Label>
            <Input
              id="eod-phone"
              dir="ltr"
              inputMode="tel"
              placeholder="+971 50 123 4567"
              value={phone}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'eod-phone-error' : undefined}
              onChange={(e) => {
                setPhone(e.target.value)
                setError(null)
              }}
            />
            {error && (
              <p id="eod-phone-error" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => void copy()}>
            {copied ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Copy className="size-4" aria-hidden />
            )}
            {t('rep.eod.copy')}
          </Button>
          <Button onClick={send}>
            <Send className="size-4 rtl:-scale-x-100" aria-hidden />
            {t('rep.eod.send')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
