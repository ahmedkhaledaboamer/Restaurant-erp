import { Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  CalendarDays,
  ChevronRight,
  FileWarning,
  Landmark,
  MessageSquareText,
  PackageX,
  Star,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useCashBank, useSettlementSummary } from '@/features/accounting/api/use-accounting'
import { useExpenseSummary } from '@/features/expenses/api/use-expenses'
import { useStockAlerts } from '@/features/inventory/api/use-inventory'
import { useExpiringDocuments } from '@/features/employees/api/use-employees'
import type { Range } from '@/features/reports/api/people-adapters'
import { useReservations } from '@/features/reservations/api/use-reservations'
import { useReviewSummary, useReviews } from '@/features/reviews/api/use-reviews'
import { useVatPeriods, useVatSummary } from '@/features/vat/api/use-vat'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'

function Panel({
  title,
  icon: Icon,
  link,
  children,
  className,
}: {
  title: string
  icon: typeof Star
  link?: { to: string; label: string }
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <Icon className="size-4 text-muted-foreground" aria-hidden />
        <h3 className="text-sm font-semibold">{title}</h3>
        {link && (
          <Link
            to={link.to}
            className="ms-auto flex items-center gap-0.5 rounded text-xs font-medium text-primary hover:underline"
          >
            {link.label}
            <ChevronRight className="size-3.5 rtl:rotate-180" aria-hidden />
          </Link>
        )}
      </div>
      <div className="flex-1">{children}</div>
    </Card>
  )
}

const Rows = () => (
  <div className="space-y-2 p-4">
    {[0, 1, 2, 3].map((i) => (
      <Skeleton key={i} className="h-9 w-full" />
    ))}
  </div>
)

/* ─── Stock alerts (Phase 4) ─────────────────────────────────────────────── */

export function StockAlertsPanel() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const alerts = useStockAlerts()
  const list = (alerts.data ?? [])
    .filter((a) => !a.read || a.severity === 'critical')
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'critical' ? -1 : 1))
  return (
    <Panel
      title={t('dash.panels.stock')}
      icon={PackageX}
      link={{ to: '/inventory/alerts', label: t('dash.panels.viewAll') }}
    >
      {alerts.isPending ? (
        <Rows />
      ) : alerts.isError ? (
        <ErrorState compact error={alerts.error} onRetry={() => void alerts.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState compact icon={PackageX} title={t('dash.panels.stockEmpty')} />
      ) : (
        <ul className="divide-y">
          {list.slice(0, 6).map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <AlertTriangle
                className={cn(
                  'size-4 shrink-0',
                  a.severity === 'critical' ? 'text-destructive' : 'text-warning',
                )}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate">
                {f.pick(String(a.params.nameEn ?? ''), String(a.params.nameAr ?? '')) ||
                  t(`bo.alerts.kinds.${a.kind}`)}
              </span>
              <Badge
                variant={a.severity === 'critical' ? 'destructive' : 'warning'}
                className="shrink-0"
              >
                {t(`bo.alerts.kinds.${a.kind}`)}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

/* ─── Expiring documents (5A) ───────────────────────────────────────────── */

export function ExpiringDocumentsPanel({ branchId }: { branchId: string | null }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  // Staff ID and visa dates are HR data: only for people who can open the employee files
  const allowed = usePermission('employees.view')
  const docs = useExpiringDocuments(30, allowed)
  if (!allowed) return null
  const list = (docs.data ?? []).filter((d) => !branchId || d.branchId === branchId)
  return (
    <Panel
      title={t('dash.panels.documents')}
      icon={FileWarning}
      link={{ to: '/employees', label: t('dash.panels.viewAll') }}
    >
      {docs.isPending ? (
        <Rows />
      ) : docs.isError ? (
        <ErrorState compact error={docs.error} onRetry={() => void docs.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState compact icon={FileWarning} title={t('dash.panels.documentsEmpty')} />
      ) : (
        <ul className="divide-y">
          {list.slice(0, 6).map((d) => (
            <li
              key={`${d.employeeId}-${d.type}`}
              className="flex items-center gap-3 px-4 py-2.5 text-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{d.employeeName}</div>
                <div className="text-xs text-muted-foreground">
                  {t(`hr.documents.types.${d.type}`)} · {f.date(d.expiresAt)}
                </div>
              </div>
              <Badge variant={d.daysLeft <= 7 ? 'destructive' : 'warning'} className="num shrink-0">
                {d.daysLeft < 0
                  ? t('dash.panels.expired')
                  : d.daysLeft === 0
                    ? t('dash.panels.expiresToday')
                    : t('dash.panels.daysLeft', { count: d.daysLeft })}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

/* ─── Today's reservations (5A) ─────────────────────────────────────────── */

export function ReservationsTodayPanel({
  today,
  branchId,
}: {
  today: string
  branchId: string | null
}) {
  const { t } = useTranslation()
  const allowed = usePermission('reservations.view')
  const res = useReservations(
    {
      page: 1,
      pageSize: 200,
      sort: [{ id: 'date', desc: false }],
      filters: { date: { from: today, to: today }, branch: branchId ? [branchId] : undefined },
    },
    allowed,
  )
  if (!allowed) return null
  const list = (res.data?.data ?? []).filter((r) => r.status !== 'cancelled')
  const covers = list.reduce((s, r) => s + r.partySize, 0)
  return (
    <Panel
      title={t('dash.panels.reservations')}
      icon={CalendarDays}
      link={{ to: '/reservations', label: t('dash.panels.viewAll') }}
    >
      {res.isPending ? (
        <Rows />
      ) : res.isError ? (
        <ErrorState compact error={res.error} onRetry={() => void res.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState compact icon={CalendarDays} title={t('dash.panels.reservationsEmpty')} />
      ) : (
        <>
          <p className="px-4 pt-3 text-xs text-muted-foreground">
            {t('dash.panels.covers', { count: covers, bookings: list.length })}
          </p>
          <ul className="divide-y">
            {list.slice(0, 6).map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="num w-12 shrink-0 font-medium">{r.time}</span>
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <span className="num shrink-0 text-muted-foreground">
                  {t('dash.panels.party', { count: r.partySize })}
                </span>
                <Badge variant="outline" className="shrink-0 font-normal">
                  {t(`crm.reservations.status.${r.status}`)}
                </Badge>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  )
}

/* ─── Latest reviews (5A) ───────────────────────────────────────────────── */

export function ReviewsPanel({ range }: { range: Range }) {
  // The review list needs customers.view; the summary is open to dashboard users too
  return usePermission('customers.view') ? <ReviewsPanelBody range={range} /> : null
}

function ReviewsPanelBody({ range }: { range: Range }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const reviews = useReviews({
    page: 1,
    pageSize: 4,
    sort: [{ id: 'createdAt', desc: true }],
    filters: range.branchId ? { branch: [range.branchId] } : undefined,
  })
  const summary = useReviewSummary(range)
  const list = reviews.data?.data ?? []
  return (
    <Panel
      title={t('dash.panels.reviews')}
      icon={MessageSquareText}
      link={{ to: '/reviews', label: t('dash.panels.viewAll') }}
    >
      {reviews.isPending ? (
        <Rows />
      ) : reviews.isError ? (
        <ErrorState compact error={reviews.error} onRetry={() => void reviews.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState compact icon={MessageSquareText} title={t('dash.panels.reviewsEmpty')} />
      ) : (
        <>
          {summary.data && summary.data.count > 0 && (
            <p className="flex items-center gap-1.5 px-4 pt-3 text-xs text-muted-foreground">
              <Star className="size-3.5 fill-gold text-gold" aria-hidden />
              {t('dash.panels.reviewAverage', {
                average: f.num(summary.data.average, 1),
                count: summary.data.count,
              })}
            </p>
          )}
          <ul className="divide-y">
            {list.map((r) => (
              <li key={r.id} className="space-y-1 px-4 py-2.5 text-sm">
                <div className="flex items-center gap-2">
                  <span
                    role="img"
                    className="flex shrink-0"
                    aria-label={t('dash.panels.stars', { count: r.rating })}
                  >
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={cn(
                          'size-3.5',
                          s <= r.rating ? 'fill-gold text-gold' : 'text-muted-foreground/40',
                        )}
                        aria-hidden
                      />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{r.customerName}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {f.date(r.createdAt)}
                  </span>
                </div>
                {r.comment && <p className="line-clamp-2 text-muted-foreground">{r.comment}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  )
}

/* ─── Finance (accountant / owner) ──────────────────────────────────────── */

export function FinancePanel({ range }: { range: Range }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const periods = useVatPeriods()
  const open =
    periods.data?.find((p) => p.status === 'due') ?? periods.data?.find((p) => p.status === 'open')
  const vat = useVatSummary(open ? { from: open.from, to: open.to, branchId: null } : null)
  const cash = useCashBank(range.branchId)
  const settlements = useSettlementSummary(range.branchId)
  const expenses = useExpenseSummary(range)
  const undeposited = (cash.data?.undeposited ?? []).reduce((s, u) => s + u.amount, 0)
  const rows: { label: string; value: string; hint?: string; to: string; loading: boolean }[] = [
    {
      label: open?.status === 'due' ? t('dash.finance.vatDue') : t('dash.finance.vatAccruing'),
      value: f.money(vat.data?.netVat ?? 0),
      hint: open ? t('dash.finance.vatBy', { date: f.date(open.dueDate) }) : undefined,
      to: '/accounting/vat',
      loading: periods.isPending || (Boolean(open) && vat.isPending),
    },
    {
      label: t('dash.finance.undeposited'),
      value: f.money(undeposited),
      hint: t('dash.finance.shifts', { count: cash.data?.undeposited.length ?? 0 }),
      to: '/accounting/cash-bank',
      loading: cash.isPending,
    },
    {
      label: t('dash.finance.payouts'),
      value: f.money(settlements.data?.pending.expected ?? 0),
      hint: t('dash.finance.payoutsCount', { count: settlements.data?.pending.count ?? 0 }),
      to: '/accounting/settlements',
      loading: settlements.isPending,
    },
    {
      label: t('dash.finance.expenses'),
      value: f.money(expenses.data?.amount ?? 0),
      hint:
        (expenses.data?.dueRecurring ?? 0) > 0
          ? t('dash.finance.recurringDue', { count: expenses.data?.dueRecurring ?? 0 })
          : undefined,
      to: '/expenses',
      loading: expenses.isPending,
    },
  ]
  return (
    <Panel title={t('dash.panels.finance')} icon={Landmark}>
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.label}>
            <Link to={r.to} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/40">
              <div className="min-w-0 flex-1">
                <div>{r.label}</div>
                {r.hint && <div className="text-xs text-muted-foreground">{r.hint}</div>}
              </div>
              {r.loading ? (
                <Skeleton className="h-5 w-24" />
              ) : (
                <span className="num font-semibold">{r.value}</span>
              )}
              <ChevronRight className="size-4 text-muted-foreground rtl:rotate-180" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
