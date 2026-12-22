import { getRouteApi, Link } from '@tanstack/react-router'
import {
  BellOff,
  CalendarClock,
  CheckCheck,
  FileWarning,
  type LucideIcon,
  PackageX,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/back-office/segmented'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { useMarkAlertsRead, useStockAlerts } from '../api/use-inventory'
import { ALERT_KINDS, type AlertKind, type StockAlert } from '../schemas/inventory.schema'
import { InventoryTabs } from './inventory-tabs'

const routeApi = getRouteApi('/_app/inventory/alerts')

const KIND_ICON: Record<AlertKind, LucideIcon> = {
  lowStock: TrendingDown,
  outOfStock: PackageX,
  expiring: CalendarClock,
  priceIncrease: TrendingUp,
  invoiceOverdue: FileWarning,
}

/** Stock, expiry, price and payables alerts; the same set feeds the top-bar notifications. */
export function AlertsPage() {
  const { t } = useTranslation()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const alerts = useStockAlerts()
  const markRead = useMarkAlertsRead()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const kind = (ALERT_KINDS as readonly string[]).includes(String(search.kind))
    ? (search.kind as AlertKind)
    : 'all'

  const list = useMemo(() => alerts.data ?? [], [alerts.data])
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0 }
    for (const a of list) {
      if (a.read) continue
      c.all = (c.all ?? 0) + 1
      c[a.kind] = (c[a.kind] ?? 0) + 1
    }
    return c
  }, [list])
  const visible = list.filter(
    (a) => (kind === 'all' || a.kind === kind) && (!unreadOnly || !a.read),
  )
  const unreadVisible = visible.filter((a) => !a.read).map((a) => a.id)

  const label = (k: string) => {
    const n = counts[k] ?? 0
    const text = k === 'all' ? t('bo.common.all') : t(`bo.alerts.kinds.${k}`)
    return n ? `${text} (${n})` : text
  }

  return (
    <>
      <PageHeader
        title={t('nav.inventory')}
        description={t('bo.alerts.description')}
        breadcrumbs={[
          { label: t('nav.inventory'), to: '/inventory' },
          { label: t('bo.inventory.tabs.alerts') },
        ]}
        actions={
          <Button
            variant="outline"
            disabled={unreadVisible.length === 0}
            loading={markRead.isPending}
            onClick={() => markRead.mutate(unreadVisible)}
          >
            <CheckCheck />
            {t('bo.alerts.markAllRead')}
          </Button>
        }
      >
        <InventoryTabs active="alerts" />
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={kind}
          onChange={(k) => void navigate({ search: k === 'all' ? {} : { kind: k }, replace: true })}
          aria-label={t('bo.alerts.filter')}
          className="max-w-full overflow-x-auto"
          options={[
            { value: 'all', label: label('all') },
            ...ALERT_KINDS.map((k) => ({ value: k, label: label(k), icon: KIND_ICON[k] })),
          ]}
        />
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={unreadOnly} onCheckedChange={setUnreadOnly} />
          {t('bo.alerts.unreadOnly')}
        </label>
      </div>

      {alerts.isError ? (
        <ErrorState error={alerts.error} onRetry={() => void alerts.refetch()} />
      ) : alerts.isPending ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={BellOff}
            title={t('bo.alerts.emptyTitle')}
            description={t('bo.alerts.emptyDescription')}
          />
        </Card>
      ) : (
        <Card className="divide-y overflow-hidden">
          {visible.map((a) => (
            <AlertRow key={a.id} alert={a} onRead={() => markRead.mutate([a.id])} />
          ))}
        </Card>
      )}
    </>
  )
}

function AlertRow({ alert, onRead }: { alert: StockAlert; onRead: () => void }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const canInventory = usePermission('inventory.view')
  const canSuppliers = usePermission('suppliers.view')
  const Icon = KIND_ICON[alert.kind]
  const p = alert.params
  const name = f.pick(String(p.nameEn ?? ''), String(p.nameAr ?? ''))
  const unit = String(p.unit ?? 'g') as 'g' | 'ml' | 'piece'

  const message = (() => {
    switch (alert.kind) {
      case 'lowStock':
      case 'outOfStock':
        return t(`bo.alerts.messages.${alert.kind}`, {
          name,
          qty: f.stockQty(Number(p.onHand), unit),
          min: f.stockQty(Number(p.minStock), unit),
        })
      case 'expiring':
        return t('bo.alerts.messages.expiring', {
          name,
          qty: f.stockQty(Number(p.qty), unit),
          date: f.date(String(p.date)),
        })
      case 'priceIncrease':
        return t('bo.alerts.messages.priceIncrease', {
          name,
          pct: f.pct(Number(p.pct)),
          before: f.money(Number(p.before)),
          after: f.money(Number(p.after)),
          unit: f.unit(String(p.unit)),
          grn: p.grn,
        })
      case 'invoiceOverdue':
        return t('bo.alerts.messages.invoiceOverdue', {
          name,
          number: p.number,
          amount: f.money(Number(p.amount)),
          count: Number(p.days),
        })
    }
  })()

  const link =
    alert.link.to === 'supplier'
      ? canSuppliers && (
          <Link
            to="/suppliers/$supplierId"
            params={{ supplierId: alert.link.id }}
            className="text-sm font-medium text-primary hover:underline"
          >
            {t('bo.alerts.openSupplier')}
          </Link>
        )
      : canInventory && (
          <Link
            to="/inventory/ingredients/$ingredientId"
            params={{ ingredientId: alert.link.id }}
            className="text-sm font-medium text-primary hover:underline"
          >
            {t('bo.alerts.openIngredient')}
          </Link>
        )

  return (
    <div className={cn('flex items-start gap-3 p-4', !alert.read && 'bg-primary/[0.03]')}>
      <span
        className={cn(
          'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full',
          alert.severity === 'critical'
            ? 'bg-destructive/10 text-destructive'
            : 'bg-warning/10 text-warning',
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn('font-medium', alert.read && 'text-muted-foreground')}>
            {t(`bo.alerts.kinds.${alert.kind}`)}
          </span>
          <Badge variant={alert.severity === 'critical' ? 'destructive' : 'warning'}>
            {t(`bo.alerts.severity.${alert.severity}`)}
          </Badge>
          {!alert.read && (
            <span
              role="img"
              className="size-2 rounded-full bg-primary"
              aria-label={t('bo.alerts.unread')}
            />
          )}
        </div>
        <p className="num mt-0.5 text-sm text-muted-foreground">{message}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-xs text-muted-foreground">{f.relative(alert.createdAt)}</span>
          {link}
        </div>
      </div>
      {!alert.read && (
        <Button variant="ghost" size="sm" onClick={onRead}>
          {t('bo.alerts.markRead')}
        </Button>
      )}
    </div>
  )
}
