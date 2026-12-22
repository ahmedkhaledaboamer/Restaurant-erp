import { getRouteApi } from '@tanstack/react-router'
import {
  Armchair,
  Banknote,
  Bike,
  Building2,
  ChefHat,
  CookingPot,
  Flame,
  HandCoins,
  Package,
  PiggyBank,
  ReceiptText,
  Timer,
  TrendingUp,
  Users,
  UsersRound,
  WalletCards,
} from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppSelector } from '@/app/hooks'
import { HBarChart } from '@/components/back-office/charts'
import { Segmented } from '@/components/back-office/segmented'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { todayIso } from '@/features/accounting/components/finance-ui'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import {
  useHourlySales,
  useItemPerformance,
  useKpis,
  usePrepTime,
  useSalesMix,
  useSalesTrend,
} from '../api/use-analytics'
import {
  changePercent,
  contiguousHours,
  type DashboardVariant,
  dashboardVariant,
  heatmapGrid,
  rangeFor,
  resolvePeriod,
  shiftDays,
  topBottom,
} from '../lib/dashboard'
import type { AnalyticsParams, SalesKpis } from '../schemas/analytics.schema'
import {
  CHANNEL_COLORS,
  DonutChart,
  Heatmap,
  MUTED_SERIES,
  PAYMENT_COLORS,
  seriesColor,
  SeriesChart,
  type SeriesDef,
  STATION_COLORS,
} from './analytics-charts'
import {
  ExpiringDocumentsPanel,
  FinancePanel,
  ReservationsTodayPanel,
  ReviewsPanel,
  StockAlertsPanel,
} from './live-panels'
import { PeriodFilters } from './period-filters'

const routeApi = getRouteApi('/_app/dashboard')

function greetingKey() {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Asia/Dubai',
    }).format(new Date()),
  )
  return hour < 12
    ? 'dashboard.greeting.morning'
    : hour < 17
      ? 'dashboard.greeting.afternoon'
      : 'dashboard.greeting.evening'
}

type Section =
  | 'salesKpis'
  | 'profitKpis'
  | 'financeKpis'
  | 'kitchenKpis'
  | 'live'
  | 'trend'
  | 'hourly'
  | 'heatmap'
  | 'mix'
  | 'items'
  | 'categories'
  | 'prep'
  | 'panels'

/** Order of the dashboard blocks per role variant (each block is also permission-gated). */
const LAYOUT: Record<DashboardVariant, Section[]> = {
  owner: [
    'salesKpis',
    'profitKpis',
    'live',
    'trend',
    'hourly',
    'mix',
    'heatmap',
    'items',
    'categories',
    'prep',
    'panels',
  ],
  manager: [
    'salesKpis',
    'live',
    'profitKpis',
    'trend',
    'hourly',
    'heatmap',
    'items',
    'mix',
    'categories',
    'prep',
    'panels',
  ],
  accountant: ['financeKpis', 'panels', 'trend', 'mix', 'categories'],
  chef: ['kitchenKpis', 'live', 'prep', 'hourly', 'items', 'categories', 'panels'],
}

/** Section 13 — the main dashboard, laid out per role and filtered by date range and branch. */
export function DashboardPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const can = usePermissions()
  const user = useAppSelector((s) => s.auth.user)
  const branchId = useAppSelector((s) => s.ui.activeBranchId)
  const variant = dashboardVariant((p) => can(p as never))
  const today = todayIso()
  const { preset, ...period } = resolvePeriod(search, today, 'today')
  const compareOn = search.compare ?? true
  const params: AnalyticsParams = { ...period, branchId, compare: compareOn ? 'previous' : 'none' }

  const money = variant !== 'chef'
  const canProfit = can(['accounting.view', 'reports.view'], 'any')
  const kpis = useKpis(params)
  const k = kpis.data?.current
  const c = kpis.data?.comparison ?? null

  const setSearch = (patch: Record<string, unknown>) =>
    void navigate({ search: (cur) => ({ ...cur, ...patch }), replace: true })

  const delta = (key: keyof SalesKpis, points = false) => {
    if (!k || !c) return undefined
    const cur = k[key] as number | null
    const prev = c[key] as number | null
    if (points) return cur == null || prev == null ? undefined : Math.round((cur - prev) * 10) / 10
    const d = changePercent(cur, prev)
    return d == null ? undefined : Math.round(d * 10) / 10
  }
  const vs = compareOn ? t('dash.vsPrevious') : undefined
  const card = (
    label: string,
    value: string,
    icon: typeof Banknote,
    key?: keyof SalesKpis,
    opts: { points?: boolean; upIsGood?: boolean; footer?: ReactNode } = {},
  ) => (
    <StatCard
      key={label}
      loading={kpis.isPending}
      label={label}
      value={value}
      icon={icon}
      delta={key ? delta(key, opts.points) : undefined}
      deltaLabel={vs}
      upIsGood={opts.upIsGood ?? true}
      footer={opts.footer}
    />
  )
  const estimated =
    kpis.data?.sources.labourEstimated && k?.labourCost != null ? (
      <Badge variant="warning" className="font-normal">
        {t('dash.kpi.estimated')}
      </Badge>
    ) : undefined

  const sections = LAYOUT[variant]
  const render = (s: Section): ReactNode => {
    switch (s) {
      case 'salesKpis':
        return (
          <div key={s} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {card(t('dash.kpi.netSales'), f.money(k?.netSales ?? 0), Banknote, 'netSales')}
            {card(t('dash.kpi.orders'), f.num(k?.orders ?? 0, 0), ReceiptText, 'orders')}
            {card(
              t('dash.kpi.averageTicket'),
              f.money(k?.averageTicket ?? 0),
              WalletCards,
              'averageTicket',
            )}
            {card(t('dash.kpi.guests'), f.num(k?.guests ?? 0, 0), Users, 'guests')}
          </div>
        )
      case 'profitKpis':
        return canProfit ? (
          <div key={s} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {card(t('dash.kpi.foodCost'), f.pct(k?.foodCostPct), ChefHat, 'foodCostPct', {
              points: true,
              upIsGood: false,
            })}
            {card(t('dash.kpi.labourCost'), f.pct(k?.labourCostPct), UsersRound, 'labourCostPct', {
              points: true,
              upIsGood: false,
              footer: estimated,
            })}
            {card(
              t('dash.kpi.grossProfit'),
              f.money(k?.grossProfit ?? 0),
              TrendingUp,
              'grossProfit',
            )}
            {card(
              t('dash.kpi.netProfit'),
              k?.netProfit == null ? '—' : f.money(k.netProfit),
              PiggyBank,
              'netProfit',
              {
                footer: estimated,
              },
            )}
          </div>
        ) : null
      case 'financeKpis':
        return (
          <div key={s} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {card(t('dash.kpi.netSales'), f.money(k?.netSales ?? 0), Banknote, 'netSales')}
            {card(
              t('dash.kpi.grossProfit'),
              f.money(k?.grossProfit ?? 0),
              TrendingUp,
              'grossProfit',
            )}
            {card(
              t('dash.kpi.netProfit'),
              k?.netProfit == null ? '—' : f.money(k.netProfit),
              PiggyBank,
              'netProfit',
              {
                footer: estimated,
              },
            )}
            {card(
              t('dash.kpi.opex'),
              f.money(k?.operatingExpenses ?? 0),
              Building2,
              'operatingExpenses',
              {
                upIsGood: false,
              },
            )}
            {card(t('dash.kpi.foodCost'), f.pct(k?.foodCostPct), ChefHat, 'foodCostPct', {
              points: true,
              upIsGood: false,
            })}
            {card(t('dash.kpi.labourCost'), f.pct(k?.labourCostPct), UsersRound, 'labourCostPct', {
              points: true,
              upIsGood: false,
              footer: estimated,
            })}
            {card(t('dash.kpi.vatCollected'), f.money(k?.vat ?? 0), HandCoins, 'vat')}
            {card(
              t('dash.kpi.averageTicket'),
              f.money(k?.averageTicket ?? 0),
              WalletCards,
              'averageTicket',
            )}
          </div>
        )
      case 'kitchenKpis':
        return (
          <KitchenKpis
            key={s}
            params={params}
            orders={k?.orders}
            ordersDelta={delta('orders')}
            vs={vs}
            loading={kpis.isPending}
            queue={kpis.data?.live.kitchenQueue}
          />
        )
      case 'live':
        return kpis.data ? <LiveStrip key={s} live={kpis.data.live} money={money} /> : null
      case 'trend':
        return money ? <TrendCard key={s} params={params} compareOn={compareOn} /> : null
      case 'hourly':
        return <HourlyCard key={s} params={params} money={money} compareOn={compareOn} />
      case 'heatmap':
        return <HeatmapCard key={s} params={params} />
      case 'mix':
        return <MixCards key={s} params={params} />
      case 'items':
        return <ItemsCard key={s} params={params} byQty={!money} />
      case 'categories':
        return <CategoriesCard key={s} params={params} byQty={!money} />
      case 'prep':
        return <PrepCard key={s} params={params} />
      case 'panels':
        return (
          <div
            key={s}
            className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2 xl:grid-cols-3"
          >
            {can('accounting.view') && <FinancePanel range={{ ...period, branchId }} />}
            {can('inventory.view') && <StockAlertsPanel />}
            <ReservationsTodayPanel today={today} branchId={branchId} />
            <ExpiringDocumentsPanel branchId={branchId} />
            <ReviewsPanel range={{ from: rangeFor('last30', today).from, to: today, branchId }} />
          </div>
        )
    }
  }

  return (
    <>
      <PageHeader
        title={t(greetingKey(), { name: user?.name.split(' ')[0] ?? '' })}
        description={t(`dash.variant.${variant}`)}
      />

      <PeriodFilters
        preset={preset}
        period={period}
        today={today}
        onChange={setSearch}
        compare={{
          value: compareOn,
          onChange: (v) => setSearch({ compare: v ? undefined : false }),
        }}
      />

      {kpis.isError ? (
        <Card>
          <ErrorState error={kpis.error} onRetry={() => void kpis.refetch()} />
        </Card>
      ) : (
        <div className="space-y-6">{sections.map(render)}</div>
      )}
    </>
  )
}

/* ─── Building blocks ───────────────────────────────────────────────────── */

function ChartCard({
  title,
  action,
  loading,
  error,
  onRetry,
  empty,
  children,
  className,
}: {
  title: string
  action?: ReactNode
  loading: boolean
  error?: unknown
  onRetry?: () => void
  empty?: boolean
  children: ReactNode
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <Card className={cn('min-w-0 p-5', className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {loading ? (
        <Skeleton className="h-56 w-full" />
      ) : error ? (
        <ErrorState compact error={error} onRetry={onRetry} />
      ) : empty ? (
        <EmptyState compact title={t('dash.noData')} description={t('dash.noDataHint')} />
      ) : (
        children
      )}
    </Card>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

function useDayLabel() {
  const { i18n } = useTranslation()
  return useMemo(() => {
    const fmt = new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-AE' : 'en-AE', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    })
    return (iso: string) => fmt.format(new Date(`${iso}T00:00:00Z`))
  }, [i18n.language])
}

function useWeekdayNames() {
  const { i18n } = useTranslation()
  return useMemo(() => {
    const fmt = new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-AE' : 'en-AE', {
      weekday: 'short',
      timeZone: 'UTC',
    })
    // 2026-01-05 is a Monday: index 0 = Monday
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2026, 0, 5 + i))))
  }, [i18n.language])
}

function KitchenKpis({
  params,
  orders,
  ordersDelta,
  vs,
  loading,
  queue,
}: {
  params: AnalyticsParams
  orders?: number
  ordersDelta?: number
  vs?: string
  loading: boolean
  queue?: number
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const prep = usePrepTime(params)
  const items = useItemPerformance(params)
  const sold = (items.data?.items ?? []).reduce((s, i) => s + i.qty, 0)
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        loading={loading}
        label={t('dash.kpi.orders')}
        value={f.num(orders ?? 0, 0)}
        icon={ReceiptText}
        delta={ordersDelta}
        deltaLabel={vs}
      />
      <StatCard
        loading={items.isPending}
        label={t('dash.kpi.itemsSold')}
        value={f.num(sold, 0)}
        icon={Package}
      />
      <StatCard
        loading={prep.isPending}
        label={t('dash.kpi.prepTime')}
        value={
          prep.data?.averageMinutes == null
            ? '—'
            : t('dash.minutes', { value: f.num(prep.data.averageMinutes, 1) })
        }
        icon={Timer}
        upIsGood={false}
      />
      <StatCard
        loading={loading}
        label={t('dash.kpi.kitchenQueue')}
        value={f.num(queue ?? 0, 0)}
        icon={Flame}
      />
    </div>
  )
}

function LiveStrip({
  live,
  money,
}: {
  live: NonNullable<ReturnType<typeof useKpis>['data']>['live']
  money: boolean
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const items = [
    {
      icon: Armchair,
      label: t('dash.live.tables'),
      value: `${f.num(live.openTables, 0)} / ${f.num(live.totalTables, 0)}`,
    },
    { icon: Users, label: t('dash.live.seated'), value: f.num(live.guestsSeated, 0) },
    { icon: ReceiptText, label: t('dash.live.active'), value: f.num(live.activeOrders, 0) },
    { icon: CookingPot, label: t('dash.live.kitchen'), value: f.num(live.kitchenQueue, 0) },
    ...(money
      ? [{ icon: Bike, label: t('dash.live.deliveries'), value: f.num(live.pendingDeliveries, 0) }]
      : []),
  ]
  return (
    <Card
      className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4"
      role="status"
      aria-live="polite"
    >
      <span className="flex items-center gap-2 text-sm font-semibold">
        <span className="relative flex size-2.5" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-success" />
        </span>
        {t('dash.live.title')}
      </span>
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-2 text-sm">
          <i.icon className="size-4 text-muted-foreground" aria-hidden />
          <span className="text-muted-foreground">{i.label}</span>
          <span className="num font-semibold">{i.value}</span>
        </span>
      ))}
      <span className="ms-auto text-xs text-muted-foreground">
        {t('dash.live.updated', { time: f.time(live.at) })}
      </span>
    </Card>
  )
}

function TrendCard({ params, compareOn }: { params: AnalyticsParams; compareOn: boolean }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  // One day is a single point: show the week that ends on it instead
  const singleDay = params.from === params.to
  const trend = useSalesTrend(singleDay ? { ...params, from: shiftDays(params.to, -6) } : params)
  const day = useDayLabel()
  const points = trend.data?.points ?? []
  const series: SeriesDef[] = [
    { key: 'sales', label: t('dash.charts.netSales'), color: seriesColor(0), kind: 'area' },
    ...(compareOn && trend.data?.comparePeriod
      ? [
          {
            key: 'compare',
            label: t('dash.charts.previousPeriod'),
            color: MUTED_SERIES,
            kind: 'line' as const,
            dashed: true,
          },
        ]
      : []),
  ]
  return (
    <ChartCard
      title={t('dash.charts.trend')}
      action={
        singleDay ? (
          <span className="text-xs text-muted-foreground">{t('dash.range.last7')}</span>
        ) : undefined
      }
      loading={trend.isPending}
      error={trend.error}
      onRetry={() => void trend.refetch()}
      empty={points.every((p) => !p.netSales)}
    >
      <SeriesChart
        label={t('dash.charts.trend')}
        format={(n) => f.money(n)}
        series={series}
        data={points.map((p) => ({
          label: day(p.date),
          title: p.compareDate ? `${f.date(p.date)} · ${f.date(p.compareDate)}` : f.date(p.date),
          sales: p.netSales,
          compare: p.compareNetSales,
        }))}
      />
    </ChartCard>
  )
}

function HourlyCard({
  params,
  money,
  compareOn,
}: {
  params: AnalyticsParams
  money: boolean
  compareOn: boolean
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const hourly = useHourlySales(params)
  const rows = contiguousHours(
    hourly.data?.byHour ?? [],
    (h) => h.netSales > 0 || h.orders > 0 || (h.compareNetSales ?? 0) > 0,
    (hour) => ({ hour, netSales: 0, orders: 0, compareNetSales: null }),
  )
  const series: SeriesDef[] = money
    ? [
        { key: 'sales', label: t('dash.charts.netSales'), color: seriesColor(0) },
        ...(compareOn && rows.some((r) => r.compareNetSales != null)
          ? [
              {
                key: 'compare',
                label: t('dash.charts.previousPeriod'),
                color: MUTED_SERIES,
                kind: 'line' as const,
                dashed: true,
              },
            ]
          : []),
      ]
    : [{ key: 'orders', label: t('dash.charts.orders'), color: seriesColor(2) }]
  return (
    <ChartCard
      title={money ? t('dash.charts.byHour') : t('dash.charts.ordersByHour')}
      loading={hourly.isPending}
      error={hourly.error}
      onRetry={() => void hourly.refetch()}
      empty={rows.length === 0}
    >
      <SeriesChart
        label={t('dash.charts.byHour')}
        format={(n) => (money ? f.money(n) : f.num(n, 0))}
        series={series}
        data={rows.map((h) => ({
          label: `${pad(h.hour)}:00`,
          sales: h.netSales,
          compare: h.compareNetSales,
          orders: h.orders,
        }))}
      />
    </ChartCard>
  )
}

function HeatmapCard({ params }: { params: AnalyticsParams }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const hourly = useHourlySales(params)
  const names = useWeekdayNames()
  const grid = heatmapGrid(hourly.data?.heatmap ?? [], hourly.data?.weekdays ?? [])
  return (
    <ChartCard
      title={t('dash.charts.heatmap')}
      action={<span className="text-xs text-muted-foreground">{t('dash.charts.heatmapHint')}</span>}
      loading={hourly.isPending}
      error={hourly.error}
      onRetry={() => void hourly.refetch()}
      empty={grid.hours.length === 0}
    >
      <Heatmap
        label={t('dash.charts.heatmap')}
        hours={grid.hours}
        hourLabel={(h) => pad(h)}
        format={(n) => f.money(n)}
        rows={grid.rows.map((r) => ({ label: names[r.weekday]!, cells: r.cells }))}
      />
    </ChartCard>
  )
}

function MixCards({ params }: { params: AnalyticsParams }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const mix = useSalesMix(params)
  const channels = (mix.data?.channels ?? []).map((c) => ({
    key: c.type,
    label: t(`ops.type.${c.type}`),
    value: c.netSales,
    color: CHANNEL_COLORS[c.type] ?? seriesColor(0),
  }))
  const payments = (mix.data?.payments ?? []).map((p) => ({
    key: p.method,
    label: p.method === 'aggregator' ? t('ops.type.aggregator') : t(`ops.method.${p.method}`),
    value: p.amount,
    color: PAYMENT_COLORS[p.method] ?? seriesColor(2),
  }))
  const total = channels.reduce((s, c) => s + c.value, 0)
  const share = (n: number) => f.pct(n, 0)
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <ChartCard
        title={t('dash.charts.channels')}
        loading={mix.isPending}
        error={mix.error}
        onRetry={() => void mix.refetch()}
        empty={total === 0}
      >
        <DonutChart
          data={channels}
          label={t('dash.charts.channels')}
          format={(n) => f.money(n)}
          share={share}
          center={{ value: f.currencyCompact(total), caption: t('dash.charts.netSales') }}
        />
      </ChartCard>
      <ChartCard
        title={t('dash.charts.payments')}
        loading={mix.isPending}
        error={mix.error}
        onRetry={() => void mix.refetch()}
        empty={payments.every((p) => !p.value)}
      >
        <DonutChart
          data={payments}
          label={t('dash.charts.payments')}
          format={(n) => f.money(n)}
          share={share}
        />
      </ChartCard>
    </div>
  )
}

function ItemsCard({ params, byQty }: { params: AnalyticsParams; byQty: boolean }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const items = useItemPerformance(params)
  const [side, setSide] = useState<'top' | 'bottom'>('top')
  const metric = (i: { qty: number; netSales: number }) => (byQty ? i.qty : i.netSales)
  const split = topBottom(items.data?.items ?? [], metric, 8)
  const list = side === 'top' ? split.top : split.bottom
  return (
    <ChartCard
      title={byQty ? t('dash.charts.itemsQty') : t('dash.charts.items')}
      action={
        <Segmented
          size="sm"
          value={side}
          onChange={setSide}
          aria-label={t('dash.charts.items')}
          options={[
            { value: 'top', label: t('dash.charts.top') },
            { value: 'bottom', label: t('dash.charts.bottom') },
          ]}
        />
      }
      loading={items.isPending}
      error={items.error}
      onRetry={() => void items.refetch()}
      empty={list.length === 0}
    >
      <HBarChart
        label={t('dash.charts.items')}
        format={(n) => (byQty ? f.num(n, 0) : f.money(n))}
        data={list.map((i) => {
          const name = f.pick(i.nameEn, i.nameAr)
          const size = i.sizeNameEn ? ` (${f.pick(i.sizeNameEn, i.sizeNameAr ?? '')})` : ''
          return {
            key: i.key,
            label: `${name}${size}`,
            value: metric(i),
            title: `${name}${size} · ${f.num(i.qty, 0)}`,
          }
        })}
      />
    </ChartCard>
  )
}

function CategoriesCard({ params, byQty }: { params: AnalyticsParams; byQty: boolean }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const mix = useSalesMix(params)
  const cats = [...(mix.data?.categories ?? [])].sort((a, b) =>
    byQty ? b.qty - a.qty : b.netSales - a.netSales,
  )
  return (
    <ChartCard
      title={t('dash.charts.categories')}
      loading={mix.isPending}
      error={mix.error}
      onRetry={() => void mix.refetch()}
      empty={cats.length === 0}
    >
      <HBarChart
        label={t('dash.charts.categories')}
        format={(n) => (byQty ? f.num(n, 0) : f.money(n))}
        data={cats.map((c) => ({
          key: c.categoryId,
          label: f.pick(c.nameEn, c.nameAr),
          value: byQty ? c.qty : c.netSales,
          title: `${f.pick(c.nameEn, c.nameAr)} · ${f.pct(c.share)}`,
        }))}
      />
    </ChartCard>
  )
}

function PrepCard({ params }: { params: AnalyticsParams }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const prep = usePrepTime(params)
  const minutes = (n: number) => t('dash.minutes', { value: f.num(n, 1) })
  const stations = prep.data?.byStation ?? []
  const hours = contiguousHours(
    prep.data?.byHour ?? [],
    (h) => h.items > 0,
    (hour) => ({ hour, items: 0, averageMinutes: 0 }),
  )
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <ChartCard
        title={t('dash.charts.prepStation')}
        action={
          prep.data?.averageMinutes != null ? (
            <span className="text-xs text-muted-foreground">
              {t('dash.charts.prepAverage', { value: minutes(prep.data.averageMinutes) })}
            </span>
          ) : undefined
        }
        loading={prep.isPending}
        error={prep.error}
        onRetry={() => void prep.refetch()}
        empty={stations.length === 0}
      >
        <SeriesChart
          label={t('dash.charts.prepStation')}
          format={minutes}
          axisFormat={(n) => f.num(n, 0)}
          legend={false}
          height={220}
          series={stations.map((s) => ({
            key: s.station,
            label: t(`kds.station.${s.station}`),
            color: STATION_COLORS[s.station] ?? seriesColor(0),
            stack: 'm',
          }))}
          data={stations.map((s) => ({
            label: t(`kds.station.${s.station}`),
            title: `${t(`kds.station.${s.station}`)} · ${f.num(s.items, 0)}`,
            [s.station]: s.averageMinutes,
          }))}
        />
      </ChartCard>
      <ChartCard
        title={t('dash.charts.prepHour')}
        loading={prep.isPending}
        error={prep.error}
        onRetry={() => void prep.refetch()}
        empty={hours.length === 0}
      >
        <SeriesChart
          label={t('dash.charts.prepHour')}
          format={minutes}
          axisFormat={(n) => f.num(n, 0)}
          height={220}
          series={[
            { key: 'minutes', label: t('dash.kpi.prepTime'), color: seriesColor(2), kind: 'line' },
          ]}
          data={hours.map((h) => ({
            label: `${pad(h.hour)}:00`,
            minutes: h.items > 0 ? h.averageMinutes : null,
          }))}
        />
      </ChartCard>
    </div>
  )
}
