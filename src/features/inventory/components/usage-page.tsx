import { getRouteApi, Link } from '@tanstack/react-router'
import { ArrowDownUp, ClipboardList, Gauge, Receipt, Scale, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useStockCounts, useUsageReport } from '../api/use-inventory'
import type { UsageRow } from '../schemas/inventory.schema'
import { InventoryTabs } from './inventory-tabs'

const routeApi = getRouteApi('/_app/inventory/usage')
/** Variance (either way) above this share of the expected usage is flagged. */
const WARN_PCT = 5
const ALERT_PCT = 10

type SortKey = 'varianceValue' | 'variancePct' | 'name'

/**
 * Theoretical vs actual usage between two approved full counts.
 * actual = opening + purchases ± transfers − returns − closing; expected = sold (recipes) + logged waste.
 */
export function UsagePage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const from = typeof search.from === 'string' ? search.from : undefined
  const to = typeof search.to === 'string' ? search.to : undefined
  const counts = useStockCounts({
    page: 1,
    pageSize: 100,
    filters: { status: ['approved'], type: ['full'] },
  })
  const report = useUsageReport(from, to)
  const [q, setQ] = useState('')
  const [onlyFlagged, setOnlyFlagged] = useState(false)
  const [sort, setSort] = useState<SortKey>('varianceValue')

  const countOptions = (counts.data?.data ?? [])
    .filter((c) => c.submittedAt)
    .map((c) => ({
      value: c.id,
      label: `${c.number} · ${f.date(c.submittedAt)}`,
      at: c.submittedAt!,
    }))
  const data = report.data
  const setRange = (key: 'from' | 'to', id: string) =>
    void navigate({ search: { ...search, [key]: id }, replace: true })

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = (data?.rows ?? []).filter(
      (r) =>
        (!needle || r.nameEn.toLowerCase().includes(needle) || r.nameAr.includes(needle)) &&
        (!onlyFlagged || Math.abs(r.variancePct ?? 0) >= WARN_PCT),
    )
    const key: Record<SortKey, (r: UsageRow) => number | string> = {
      varianceValue: (r) => -Math.abs(r.varianceValue),
      variancePct: (r) => -Math.abs(r.variancePct ?? 0),
      name: (r) => f.pick(r.nameEn, r.nameAr),
    }
    return [...list].sort((a, b) => {
      const x = key[sort](a)
      const y = key[sort](b)
      return typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)
    })
  }, [data, q, onlyFlagged, sort, f])

  const totals = data?.totals
  const variancePct =
    totals && totals.theoreticalValue > 0
      ? (totals.varianceValue / totals.theoreticalValue) * 100
      : null
  const flagged = (data?.rows ?? []).filter((r) => Math.abs(r.variancePct ?? 0) >= WARN_PCT).length

  const sortHead = (key: SortKey, label: string, className?: string) => (
    <TableHead className={className} aria-sort={sort === key ? 'descending' : undefined}>
      <button
        type="button"
        onClick={() => setSort(key)}
        className={cn(
          'inline-flex items-center gap-1 hover:text-foreground',
          sort === key && 'text-foreground',
        )}
      >
        {label}
        <ArrowDownUp className="size-3" aria-hidden />
      </button>
    </TableHead>
  )

  return (
    <>
      <PageHeader
        title={t('nav.inventory')}
        description={t('bo.usage.description')}
        breadcrumbs={[
          { label: t('nav.inventory'), to: '/inventory' },
          { label: t('bo.inventory.tabs.usage') },
        ]}
      >
        <InventoryTabs active="usage" />
      </PageHeader>

      <Card className="mb-6 flex flex-wrap items-end gap-4 p-4">
        {(['from', 'to'] as const).map((key) => (
          <div key={key} className="grid min-w-56 gap-1.5">
            <Label htmlFor={`usage-${key}`}>
              {t(key === 'from' ? 'bo.usage.openingCount' : 'bo.usage.closingCount')}
            </Label>
            <Select
              value={(key === 'from' ? data?.openingCount?.id : data?.closingCount?.id) ?? ''}
              onValueChange={(v) => setRange(key, v)}
              disabled={countOptions.length < 2}
            >
              <SelectTrigger id={`usage-${key}`}>
                <SelectValue placeholder={t('bo.common.select')} />
              </SelectTrigger>
              <SelectContent>
                {countOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        <p className="max-w-md text-xs text-muted-foreground">{t('bo.usage.formula')}</p>
      </Card>

      {report.isError ? (
        <ErrorState error={report.error} onRetry={() => void report.refetch()} />
      ) : report.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : !data?.openingCount || !data.closingCount ? (
        <Card>
          <EmptyState
            icon={ClipboardList}
            title={t('bo.usage.emptyTitle')}
            description={t('bo.usage.emptyDescription')}
            action={
              <Button asChild variant="outline">
                <Link to="/inventory/counts">{t('bo.inventory.tabs.counts')}</Link>
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={t('bo.usage.theoretical')}
              value={f.money(totals?.theoreticalValue ?? 0)}
              icon={Receipt}
              footer={t('bo.usage.period', { from: f.date(data.from), to: f.date(data.to) })}
            />
            <StatCard
              label={t('bo.usage.actual')}
              value={f.money(totals?.actualValue ?? 0)}
              icon={Scale}
            />
            <StatCard
              label={t('bo.usage.variance')}
              value={
                <span className={cn((totals?.varianceValue ?? 0) > 0 && 'text-destructive')}>
                  {(totals?.varianceValue ?? 0) > 0 ? '+' : ''}
                  {f.money(totals?.varianceValue ?? 0)}
                </span>
              }
              icon={Gauge}
              footer={t('bo.usage.varianceFooter', { pct: f.pct(variancePct) })}
            />
            <StatCard
              label={t('bo.usage.flagged', { pct: WARN_PCT })}
              value={f.num(flagged, 0)}
              icon={Search}
              footer={t('bo.usage.ingredientsCompared', { count: data.rows.length })}
            />
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('bo.usage.search')}
                aria-label={t('bo.usage.search')}
                leading={<Search className="size-4" />}
                className="w-64"
              />
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={onlyFlagged} onCheckedChange={setOnlyFlagged} />
                {t('bo.usage.onlyFlagged', { pct: WARN_PCT })}
              </label>
            </div>
            {rows.length === 0 ? (
              <EmptyState compact title={t('bo.usage.noRows')} />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {sortHead('name', t('bo.common.ingredient'), 'min-w-48')}
                      <TableHead className="text-end">{t('bo.usage.opening')}</TableHead>
                      <TableHead className="text-end">{t('bo.usage.purchases')}</TableHead>
                      <TableHead className="text-end">{t('bo.usage.closing')}</TableHead>
                      <TableHead className="text-end">{t('bo.usage.sold')}</TableHead>
                      <TableHead className="text-end">{t('bo.usage.waste')}</TableHead>
                      <TableHead className="text-end">{t('bo.usage.actualQty')}</TableHead>
                      <TableHead className="text-end">{t('bo.usage.varianceQty')}</TableHead>
                      {sortHead('variancePct', t('bo.usage.variancePct'), 'text-end')}
                      {sortHead('varianceValue', t('bo.usage.varianceValue'), 'text-end')}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => {
                      const pct = Math.abs(r.variancePct ?? 0)
                      const tone =
                        pct >= ALERT_PCT
                          ? 'text-destructive'
                          : pct >= WARN_PCT
                            ? 'text-warning'
                            : 'text-muted-foreground'
                      const q2 = (n: number) => f.stockQty(n, r.baseUnit)
                      return (
                        <TableRow
                          key={r.ingredientId}
                          className={cn(pct >= ALERT_PCT && 'bg-destructive/5')}
                        >
                          <TableCell>
                            <Link
                              to="/inventory/ingredients/$ingredientId"
                              params={{ ingredientId: r.ingredientId }}
                              className="font-medium hover:underline"
                            >
                              {f.pick(r.nameEn, r.nameAr)}
                            </Link>
                          </TableCell>
                          <TableCell className="num whitespace-nowrap text-end text-muted-foreground">
                            {q2(r.opening)}
                          </TableCell>
                          <TableCell className="num whitespace-nowrap text-end text-muted-foreground">
                            {q2(r.purchases + r.transfersIn - r.transfersOut - r.returns)}
                          </TableCell>
                          <TableCell className="num whitespace-nowrap text-end text-muted-foreground">
                            {q2(r.closing)}
                          </TableCell>
                          <TableCell className="num whitespace-nowrap text-end">
                            {q2(r.theoretical)}
                          </TableCell>
                          <TableCell className="num whitespace-nowrap text-end">
                            {q2(r.waste)}
                          </TableCell>
                          <TableCell className="num whitespace-nowrap text-end font-medium">
                            {q2(r.actual)}
                          </TableCell>
                          <TableCell className={cn('num whitespace-nowrap text-end', tone)}>
                            {r.variance > 0 ? '+' : r.variance < 0 ? '−' : ''}
                            {q2(Math.abs(r.variance))}
                          </TableCell>
                          <TableCell
                            className={cn('num whitespace-nowrap text-end font-medium', tone)}
                          >
                            {r.variancePct === null
                              ? '—'
                              : `${r.variancePct > 0 ? '+' : ''}${f.pct(r.variancePct)}`}
                          </TableCell>
                          <TableCell
                            className={cn('num whitespace-nowrap text-end font-medium', tone)}
                          >
                            {r.varianceValue > 0 ? '+' : r.varianceValue < 0 ? '−' : ''}
                            {f.money(Math.abs(r.varianceValue))}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
            <p className="border-t p-3 text-xs text-muted-foreground">
              {t('bo.usage.legend', { warn: WARN_PCT, alert: ALERT_PCT })}
            </p>
          </Card>
        </>
      )}
    </>
  )
}
