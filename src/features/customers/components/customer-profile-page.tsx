import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import {
  CalendarClock,
  Coins,
  Heart,
  MessageSquareQuote,
  Pencil,
  ReceiptText,
  Star,
  TicketPercent,
  Trash2,
} from 'lucide-react'
import { type ReactNode, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BlockSkeleton, InfoList, Initials } from '@/features/employees/components/people-shared'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { isApiError } from '@/services/api'
import { useAdjustPoints, useCustomerProfile, useDeleteCustomer } from '../api/use-customers'
import type { CrmCustomer, CustomerProfile } from '../schemas/crm.schema'
import { CustomerFormDrawer } from './customer-form-drawer'
import { TagBadges, TierBadge } from './customer-shared'

const routeApi = getRouteApi('/_app/customers/$customerId')
const TABS = ['orders', 'favourites', 'points', 'reviews', 'reservations', 'coupons'] as const
type Tab = (typeof TABS)[number]

export function CustomerProfilePage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const go = useNavigate()
  const { customerId } = routeApi.useParams()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const profile = useCustomerProfile(customerId)
  const remove = useDeleteCustomer()
  const [editOpen, setEditOpen] = useState(false)
  const [pointsOpen, setPointsOpen] = useState(false)
  const tab: Tab = (TABS as readonly string[]).includes(String(search.tab))
    ? (search.tab as Tab)
    : 'orders'

  if (profile.isError)
    return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />
  if (!profile.data)
    return (
      <div className="space-y-4">
        <BlockSkeleton rows={2} />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <BlockSkeleton rows={8} />
          <BlockSkeleton rows={8} />
        </div>
      </div>
    )
  const p = profile.data
  const c = p.customer
  const count = (k: Tab) =>
    ({
      orders: p.orders.length,
      favourites: p.favourites.length,
      points: p.points.length,
      reviews: p.reviews.length,
      reservations: p.reservations.length,
      coupons: p.coupons.length,
    })[k]

  return (
    <>
      <PageHeader
        title={c.name}
        breadcrumbs={[
          { label: t('nav.groups.customers') },
          { label: t('nav.customers'), to: '/customers' },
          { label: c.name },
        ]}
        leading={<Initials name={c.name} className="size-12 text-base" />}
        actions={
          <div className="flex gap-2">
            <Can permission="customers.edit">
              <Button variant="outline" onClick={() => setPointsOpen(true)}>
                <Coins />
                {t('crm.points.adjust')}
              </Button>
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil />
                {t('common.edit')}
              </Button>
            </Can>
            <Can permission="customers.delete">
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('common.delete')}
                onClick={async () => {
                  const ok = await confirm({
                    title: t('crm.customers.deleteTitle', { name: c.name }),
                    description: t('crm.customers.deleteDescription'),
                    confirmLabel: t('common.delete'),
                    destructive: true,
                  })
                  if (ok)
                    remove.mutate(
                      { id: c.id, name: c.name },
                      { onSuccess: () => void go({ to: '/customers' }) },
                    )
                }}
              >
                <Trash2 />
              </Button>
            </Can>
          </div>
        }
      >
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <TierBadge tier={c.tier} />
          <TagBadges tags={c.tags} />
          {c.hasAccount && <Badge variant="outline">{t('crm.fields.hasAccount')}</Badge>}
        </div>
      </PageHeader>

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t('crm.fields.visits')}
          value={locale.number(c.visits)}
          icon={ReceiptText}
        />
        <StatCard label={t('crm.fields.totalSpent')} value={locale.currency(c.totalSpent)} />
        <StatCard label={t('crm.fields.averageTicket')} value={locale.currency(c.averageTicket)} />
        <StatCard label={t('crm.fields.points')} value={locale.number(c.points)} icon={Coins} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t('crm.profile.details')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <InfoList
              items={[
                {
                  label: t('crm.fields.phone'),
                  value: <span className="ltr-content num">{locale.phone(c.phone)}</span>,
                },
                { label: t('crm.fields.email'), value: c.email ?? '—' },
                {
                  label: t('crm.fields.language'),
                  value: c.language === 'ar' ? 'العربية' : 'English',
                },
                {
                  label: t('crm.fields.birthday'),
                  value: c.birthday ? <span className="num">{c.birthday}</span> : '—',
                },
                { label: t('crm.fields.createdAt'), value: locale.date(c.createdAt) },
                {
                  label: t('crm.fields.lastVisit'),
                  value: c.lastVisitAt ? locale.relative(c.lastVisitAt) : '—',
                },
                {
                  label: t('crm.fields.marketingOptIn'),
                  value: c.marketingOptIn ? t('common.yes') : t('common.no'),
                },
              ]}
            />
            {c.notes && (
              <div>
                <div className="mb-1 text-xs font-medium text-muted-foreground">
                  {t('crm.fields.notes')}
                </div>
                <p className="whitespace-pre-wrap text-sm">{c.notes}</p>
              </div>
            )}
            {p.addresses.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-medium text-muted-foreground">
                  {t('crm.profile.addresses')}
                </div>
                <ul className="space-y-1 text-sm">
                  {p.addresses.map((a) => (
                    <li key={a.id}>
                      <span className="font-medium">{a.label}</span>
                      {a.isDefault && (
                        <Badge variant="muted" className="ms-2 px-1.5 py-0 text-[10px]">
                          {t('crm.profile.default')}
                        </Badge>
                      )}
                      <div className="text-muted-foreground">{a.line}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        <Tabs
          value={tab}
          onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}
        >
          <TabsList className="h-auto flex-wrap">
            {TABS.map((k) => (
              <TabsTrigger key={k} value={k}>
                {t(`crm.profile.tabs.${k}`)}
                <span className="num ms-1 text-xs text-muted-foreground">{count(k)}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="orders">
            <OrdersTab orders={p.orders} />
          </TabsContent>
          <TabsContent value="favourites">
            <Section
              empty={!p.favourites.length}
              icon={Heart}
              title={t('crm.profile.noFavourites')}
            >
              <ul className="divide-y">
                {p.favourites.map((f, i) => (
                  <li key={f.itemId} className="flex items-center gap-3 p-3 text-sm">
                    <span className="num w-5 text-muted-foreground">{i + 1}</span>
                    <span className="flex-1 font-medium">{locale.pick(f.nameEn, f.nameAr)}</span>
                    <span className="num text-muted-foreground">
                      {t('crm.profile.timesOrdered', { count: f.count })}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          </TabsContent>
          <TabsContent value="points">
            <PointsTab profile={p} />
          </TabsContent>
          <TabsContent value="reviews">
            <Section
              empty={!p.reviews.length}
              icon={MessageSquareQuote}
              title={t('crm.profile.noReviews')}
            >
              <ul className="divide-y">
                {p.reviews.map((r) => (
                  <li key={r.id} className="space-y-1 p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <Stars value={r.rating} />
                      <span className="text-xs text-muted-foreground">
                        {locale.date(r.createdAt)}
                      </span>
                    </div>
                    {r.comment && <p>{r.comment}</p>}
                  </li>
                ))}
              </ul>
              <div className="border-t p-3 text-end">
                <Button asChild variant="link" size="sm">
                  <Link to="/reviews">{t('crm.reviews.openInbox')}</Link>
                </Button>
              </div>
            </Section>
          </TabsContent>
          <TabsContent value="reservations">
            <Section
              empty={!p.reservations.length}
              icon={CalendarClock}
              title={t('crm.profile.noReservations')}
            >
              <table className="w-full text-sm">
                <tbody>
                  {p.reservations.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="num p-3 font-medium">{r.code}</td>
                      <td className="num p-3">
                        {locale.date(`${r.date}T12:00:00Z`)} · {r.time}
                      </td>
                      <td className="p-3">
                        {t('crm.reservations.guests', { count: r.partySize })}
                      </td>
                      <td className="p-3 text-end">
                        <Badge variant="outline">{t(`crm.reservations.status.${r.status}`)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          </TabsContent>
          <TabsContent value="coupons">
            <Section
              empty={!p.coupons.length}
              icon={TicketPercent}
              title={t('crm.profile.noCoupons')}
            >
              <ul className="divide-y">
                {p.coupons.map((x) => (
                  <li key={x.code} className="flex items-center justify-between p-3 text-sm">
                    <span className="num font-mono font-medium">{x.code}</span>
                    <span className="text-muted-foreground">
                      {t('crm.profile.couponUses', { count: x.uses })} · {locale.date(x.lastUsedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          </TabsContent>
        </Tabs>
      </div>

      <CustomerFormDrawer open={editOpen} onOpenChange={setEditOpen} customer={c} />
      <AdjustPointsDialog open={pointsOpen} onOpenChange={setPointsOpen} customer={c} />
    </>
  )
}

function Section({
  empty,
  icon,
  title,
  children,
}: {
  empty: boolean
  icon: typeof Heart
  title: string
  children: ReactNode
}) {
  return (
    <Card>
      <CardContent className="p-0">
        {empty ? <EmptyState compact icon={icon} title={title} /> : children}
      </CardContent>
    </Card>
  )
}

export function Stars({ value, className }: { value: number; className?: string }) {
  const { t } = useTranslation()
  return (
    <span
      className={cn('inline-flex items-center gap-0.5', className)}
      role="img"
      aria-label={t('crm.reviews.stars', { count: value })}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={cn('size-3.5', i < value ? 'fill-gold text-gold' : 'text-muted-foreground/40')}
          aria-hidden
        />
      ))}
    </span>
  )
}

function OrdersTab({ orders }: { orders: CustomerProfile['orders'] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <Section empty={!orders.length} icon={ReceiptText} title={t('crm.profile.noOrders')}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="p-3 text-start">{t('crm.profile.order')}</th>
              <th className="p-3 text-start">{t('crm.profile.date')}</th>
              <th className="p-3 text-start">{t('crm.profile.type')}</th>
              <th className="p-3 text-end">{t('crm.profile.items')}</th>
              <th className="p-3 text-end">{t('crm.profile.total')}</th>
              <th className="p-3 text-start">{t('crm.fields.status')}</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-t">
                <td className="p-3">
                  <div className="num font-medium">{o.number}</div>
                  {o.promoCode && (
                    <div className="font-mono text-[11px] text-muted-foreground">{o.promoCode}</div>
                  )}
                </td>
                <td className="num p-3 text-muted-foreground">{locale.dateTime(o.createdAt)}</td>
                <td className="p-3">{t(`ops.type.${o.type}`, { defaultValue: o.type })}</td>
                <td className="num p-3 text-end">{o.items}</td>
                <td className="num p-3 text-end font-medium">{locale.currency(o.total)}</td>
                <td className="p-3">
                  <span className="flex items-center gap-2">
                    <Badge variant={o.status === 'cancelled' ? 'destructive' : 'muted'}>
                      {t(`ops.status.${o.status}`, { defaultValue: t('crm.profile.completed') })}
                    </Badge>
                    {o.rating != null && <Stars value={o.rating} />}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

function PointsTab({ profile }: { profile: CustomerProfile }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <Section empty={!profile.points.length} icon={Coins} title={t('crm.profile.noPoints')}>
      <ul className="divide-y">
        {profile.points.map((e) => (
          <li key={e.id} className="flex items-center gap-3 p-3 text-sm">
            <span className="flex-1">
              <span className="block">{locale.pick(e.descriptionEn, e.descriptionAr)}</span>
              <span className="text-xs text-muted-foreground">{locale.dateTime(e.createdAt)}</span>
            </span>
            <span
              className={cn(
                'num font-semibold',
                e.points < 0 ? 'text-destructive' : 'text-success',
              )}
            >
              {e.points > 0 ? '+' : ''}
              {locale.number(e.points)}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function AdjustPointsDialog({
  open,
  onOpenChange,
  customer,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  customer: CrmCustomer
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const adjust = useAdjustPoints()
  const ids = { points: useId(), reason: useId() }
  const [points, setPoints] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open) {
      setPoints('')
      setReason('')
      setError(null)
    }
  }, [open])
  const n = Math.trunc(Number(points))
  const valid = Number.isFinite(n) && n !== 0 && reason.trim().length >= 2
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('crm.points.adjust')}</DialogTitle>
          <DialogDescription>
            {t('crm.points.adjustDescription', {
              name: customer.name,
              points: locale.number(customer.points),
            })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!valid) return
            adjust.mutate(
              { id: customer.id, points: n, reason: reason.trim() },
              {
                onSuccess: () => onOpenChange(false),
                onError: (err) =>
                  setError(
                    isApiError(err) && err.fieldErrors
                      ? (Object.values(err.fieldErrors)[0] ?? null)
                      : null,
                  ),
              },
            )
          }}
        >
          <div className="space-y-2">
            <Label htmlFor={ids.points}>{t('crm.points.amount')}</Label>
            <Input
              id={ids.points}
              type="number"
              step="1"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              placeholder="+100 / -50"
            />
            <p className="text-xs text-muted-foreground">
              {n && Number.isFinite(n)
                ? t('crm.points.newBalance', { points: locale.number(customer.points + n) })
                : t('crm.points.amountHint')}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor={ids.reason}>
              {t('crm.points.reason')} <span className="text-destructive">*</span>
            </Label>
            <Input
              id={ids.reason}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={120}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {t(error)}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={adjust.isPending} disabled={!valid}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
