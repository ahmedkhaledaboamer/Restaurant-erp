import { getRouteApi, Link } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import {
  CheckCheck,
  CircleDot,
  MessageSquareQuote,
  MessageSquareReply,
  Reply,
  Star,
  Undo2,
} from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TrendLine } from '@/components/back-office/charts'
import {
  DataTable,
  type FilterDef,
  RowActions,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { Stars } from '@/features/customers/components/customer-profile-page'
import { useBranchNames } from '@/features/employees/components/people-shared'
import { useRestaurantProfile } from '@/features/settings/api/use-settings'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import {
  fetchAllReviews,
  useReplyReview,
  useResolveReview,
  useReviews,
  useReviewSummary,
} from '../api/use-reviews'
import { REVIEW_SOURCES, type Review } from '../schemas/review.schema'

const routeApi = getRouteApi('/_app/reviews')
const DEFAULT_SORT: SortingState = [{ id: 'createdAt', desc: true }]

export function ReviewsPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const can = usePermissions()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const { branches, branchName } = useBranchNames()
  const summary = useReviewSummary({})
  const resolve = useResolveReview()
  const [replying, setReplying] = useState<Review | null>(null)

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'rating',
        label: t('crm.reviews.rating'),
        type: 'multiSelect',
        options: [5, 4, 3, 2, 1].map((n) => ({
          value: String(n),
          label: t('crm.reviews.stars', { count: n }),
        })),
      },
      {
        id: 'resolved',
        label: t('crm.reviews.state'),
        type: 'select',
        options: [
          { value: 'no', label: t('crm.reviews.open') },
          { value: 'yes', label: t('crm.reviews.resolved') },
        ],
      },
      {
        id: 'replied',
        label: t('crm.reviews.replied'),
        type: 'select',
        options: [
          { value: 'yes', label: t('common.yes') },
          { value: 'no', label: t('common.no') },
        ],
      },
      {
        id: 'source',
        label: t('crm.reviews.source'),
        type: 'multiSelect',
        options: REVIEW_SOURCES.map((s) => ({ value: s, label: t(`crm.reviews.sources.${s}`) })),
      },
      {
        id: 'branch',
        label: t('hr.common.branch'),
        type: 'select',
        options: branches.map((b) => ({ value: b.id, label: locale.localized(b) })),
      },
      { id: 'createdAt', label: t('crm.reviews.date'), type: 'dateRange' },
    ],
    [t, branches, locale],
  )
  const onSearchChange = useCallback(
    (next: TableSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  const [state, setState] = useTableUrlState({
    search,
    onSearchChange,
    filters,
    defaultSort: DEFAULT_SORT,
  })
  const query = useReviews(toListQuery(state))

  const columns = useMemo<ColumnDef<Review>[]>(
    () => [
      {
        id: 'rating',
        accessorKey: 'rating',
        header: t('crm.reviews.rating'),
        meta: { label: t('crm.reviews.rating'), filterId: 'rating' },
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <Stars value={row.original.rating} />
            {(row.original.food != null || row.original.service != null) && (
              <div className="whitespace-nowrap text-[11px] text-muted-foreground">
                {row.original.food != null && `${t('crm.reviews.food')} ${row.original.food}`}
                {row.original.food != null && row.original.service != null && ' · '}
                {row.original.service != null &&
                  `${t('crm.reviews.service')} ${row.original.service}`}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'customerName',
        accessorKey: 'customerName',
        header: t('crm.reviews.customer'),
        meta: { label: t('crm.reviews.customer'), headerClassName: 'min-w-40' },
        cell: ({ row }) => (
          <div>
            {row.original.customerId ? (
              <Link
                to="/customers/$customerId"
                params={{ customerId: row.original.customerId }}
                className="font-medium hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                {row.original.customerName}
              </Link>
            ) : (
              <span className="font-medium">{row.original.customerName}</span>
            )}
            <div className="text-xs text-muted-foreground">
              {t(`crm.reviews.sources.${row.original.source}`)}
              {row.original.orderNumber && (
                <span className="num"> · {row.original.orderNumber}</span>
              )}
            </div>
          </div>
        ),
      },
      {
        id: 'comment',
        accessorKey: 'comment',
        header: t('crm.reviews.comment'),
        enableSorting: false,
        meta: { label: t('crm.reviews.comment'), headerClassName: 'min-w-72' },
        cell: ({ row }) => (
          <div className="max-w-md space-y-1">
            <p
              className={cn(
                'line-clamp-2 text-sm',
                !row.original.comment && 'italic text-muted-foreground',
              )}
            >
              {row.original.comment || t('crm.reviews.noComment')}
            </p>
            {row.original.reply && (
              <p className="line-clamp-1 border-s-2 border-primary/40 ps-2 text-xs text-muted-foreground">
                <Reply className="me-1 inline size-3" aria-hidden />
                {row.original.reply.text}
              </p>
            )}
          </div>
        ),
      },
      {
        id: 'branch',
        accessorFn: (r) => branchName(r.branchId),
        header: t('hr.common.branch'),
        enableSorting: false,
        meta: { label: t('hr.common.branch'), filterId: 'branch' },
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('crm.reviews.date'),
        meta: { label: t('crm.reviews.date'), filterId: 'createdAt' },
        cell: ({ row }) => (
          <span
            className="whitespace-nowrap text-muted-foreground"
            title={locale.dateTime(row.original.createdAt)}
          >
            {locale.relative(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'resolved',
        accessorFn: (r) => (r.resolved ? 'yes' : 'no'),
        header: t('crm.reviews.state'),
        enableSorting: false,
        meta: {
          label: t('crm.reviews.state'),
          filterId: 'resolved',
          exportValue: (r) => (r.resolved ? t('crm.reviews.resolved') : t('crm.reviews.open')),
        },
        cell: ({ row }) =>
          row.original.resolved ? (
            <Badge variant="success" dot>
              {t('crm.reviews.resolved')}
            </Badge>
          ) : (
            <Badge variant={row.original.rating <= 2 ? 'destructive' : 'warning'} dot>
              {t('crm.reviews.open')}
            </Badge>
          ),
      },
      {
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => <span className="sr-only">{t('common.actions')}</span>,
        meta: { fixed: true, align: 'end' },
        cell: ({ row }) => (
          <RowActions
            label={t('common.actions')}
            actions={[
              {
                label: row.original.reply ? t('crm.reviews.editReply') : t('crm.reviews.reply'),
                icon: MessageSquareReply,
                permission: 'customers.edit',
                onSelect: () => setReplying(row.original),
              },
              {
                label: row.original.resolved
                  ? t('crm.reviews.reopen')
                  : t('crm.reviews.markResolved'),
                icon: row.original.resolved ? Undo2 : CheckCheck,
                permission: 'customers.edit',
                onSelect: () =>
                  resolve.mutate({ id: row.original.id, resolved: !row.original.resolved }),
              },
            ]}
          />
        ),
      },
    ],
    [t, locale, branchName, resolve],
  )

  const s = summary.data
  const maxDist = s ? Math.max(1, ...Object.values(s.distribution)) : 1

  return (
    <>
      <PageHeader
        title={t('nav.reviews')}
        description={t('crm.reviews.description')}
        breadcrumbs={[{ label: t('nav.groups.customers') }, { label: t('nav.reviews') }]}
      />
      {summary.isError ? (
        <ErrorState compact error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <StatCard
              loading={!s}
              label={t('crm.reviews.average')}
              value={s ? s.average.toFixed(2) : '—'}
              icon={Star}
              footer={s ? t('crm.reviews.count', { count: s.count }) : undefined}
            />
            <StatCard
              loading={!s}
              label={t('crm.reviews.unresolved')}
              value={s ? locale.number(s.unresolved) : '—'}
              icon={CircleDot}
              footer={s ? t('crm.reviews.withComment', { count: s.withComment }) : undefined}
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{t('crm.reviews.distribution')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {!s
                ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-4 w-full" />)
                : ([5, 4, 3, 2, 1] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() =>
                        setState({
                          ...state,
                          page: 1,
                          filters: { ...state.filters, rating: [String(n)] },
                        })
                      }
                      className="flex w-full items-center gap-2 text-xs hover:opacity-80"
                    >
                      <span className="sr-only">{t('crm.reviews.filterStars', { count: n })}</span>
                      <span aria-hidden className="num flex w-6 items-center gap-0.5">
                        {n}
                        <Star className="size-3 fill-gold text-gold" aria-hidden />
                      </span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <span
                          className={cn(
                            'block h-full rounded-full',
                            n >= 4 ? 'bg-success' : n === 3 ? 'bg-warning' : 'bg-destructive',
                          )}
                          style={{ width: `${(s.distribution[n] / maxDist) * 100}%` }}
                        />
                      </span>
                      <span className="num w-8 text-end text-muted-foreground">
                        {s.distribution[n]}
                      </span>
                    </button>
                  ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{t('crm.reviews.trend')}</CardTitle>
            </CardHeader>
            <CardContent>
              {!s ? (
                <Skeleton className="h-40 w-full" />
              ) : (
                <TrendLine
                  label={t('crm.reviews.trend')}
                  height={160}
                  data={s.trend.map((w) => ({
                    key: w.week,
                    label: locale.date(`${w.week}T12:00:00Z`).replace(/,? \d{4}$/, ''),
                    value: w.average,
                    title: t('crm.reviews.weekTitle', {
                      week: locale.date(`${w.week}T12:00:00Z`),
                      count: w.count,
                    }),
                  }))}
                  format={(n) => n.toFixed(2)}
                  axisFormat={(n) => n.toFixed(1)}
                />
              )}
            </CardContent>
          </Card>
        </div>
      )}
      <DataTable
        tableId="reviews"
        ariaLabel={t('nav.reviews')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(r) => r.id}
        filters={filters}
        searchPlaceholder={t('crm.reviews.searchPlaceholder')}
        onRowClick={can('customers.edit') ? (r) => setReplying(r) : undefined}
        defaultHiddenColumns={['branch']}
        exportOptions={{ fileName: 'reviews', fetchAll: (st) => fetchAllReviews(toListQuery(st)) }}
        emptyState={{
          icon: MessageSquareQuote,
          title: t('crm.reviews.emptyTitle'),
          description: t('crm.reviews.emptyDescription'),
        }}
      />
      <ReplyDialog review={replying} onClose={() => setReplying(null)} />
    </>
  )
}

function ReplyDialog({ review, onClose }: { review: Review | null; onClose: () => void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const profile = useRestaurantProfile()
  const reply = useReplyReview()
  const resolve = useResolveReview()
  const id = useId()
  const [text, setText] = useState('')
  const [alsoResolve, setAlsoResolve] = useState(true)
  useEffect(() => {
    if (!review) return
    setText(review.reply?.text ?? '')
    setAlsoResolve(!review.resolved)
  }, [review])
  const suggestion = review
    ? t(review.rating >= 4 ? 'crm.reviews.templates.positive' : 'crm.reviews.templates.negative', {
        name: review.customerName.split(' ')[0],
        restaurant: profile.data
          ? locale.pick(profile.data.nameEn, profile.data.nameAr)
          : 'Apex Aora',
      })
    : ''
  return (
    <Dialog open={review !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {t('crm.reviews.replyTitle', { name: review?.customerName ?? '' })}
          </DialogTitle>
          <DialogDescription>
            {review && t(`crm.reviews.sources.${review.source}`)}
          </DialogDescription>
        </DialogHeader>
        {review && (
          <div className="space-y-1 rounded-md bg-muted p-3 text-sm">
            <div className="flex items-center justify-between">
              <Stars value={review.rating} />
              <span className="text-xs text-muted-foreground">
                {locale.dateTime(review.createdAt)}
              </span>
            </div>
            <p className={cn(!review.comment && 'italic text-muted-foreground')}>
              {review.comment || t('crm.reviews.noComment')}
            </p>
          </div>
        )}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor={id}>{t('crm.reviews.yourReply')}</Label>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0"
              onClick={() => setText(suggestion)}
            >
              {t('crm.reviews.useTemplate')}
            </Button>
          </div>
          <Textarea
            id={id}
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={600}
          />
          {review?.reply && (
            <p className="text-xs text-muted-foreground">
              {t('crm.reviews.repliedBy', {
                name: review.reply.by,
                at: locale.dateTime(review.reply.at),
              })}
            </p>
          )}
        </div>
        {review && !review.resolved && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={alsoResolve}
              onChange={(e) => setAlsoResolve(e.target.checked)}
              className="size-4 accent-primary"
            />
            {t('crm.reviews.alsoResolve')}
          </label>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            loading={reply.isPending}
            disabled={text.trim().length < 2}
            onClick={() =>
              review &&
              reply.mutate(
                { id: review.id, text: text.trim() },
                {
                  onSuccess: () => {
                    if (alsoResolve && !review.resolved)
                      resolve.mutate({ id: review.id, resolved: true })
                    onClose()
                  },
                },
              )
            }
          >
            <MessageSquareReply />
            {t('crm.reviews.sendReply')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
