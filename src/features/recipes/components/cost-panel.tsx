import { AlertTriangle, CheckCircle2, Lightbulb } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useBoSettings } from '../api/use-recipes'
import { costMetrics, suggestedPrice } from '../lib/costing'

/**
 * Live cost panel: food cost, net price, cost %, margin and the price that would hit a target
 * cost % (prices include VAT, so the cost % is measured against the net price).
 */
export function CostPanel({
  foodCost,
  price,
  title,
  className,
}: {
  foodCost: number
  /** Selling price incl. VAT; null for sub-recipes */
  price: number | null
  title?: string
  className?: string
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const settings = useBoSettings().data
  const vat = { percent: settings?.vatPercent ?? 5, inclusive: settings?.pricesIncludeVat ?? true }
  const threshold = settings?.costThresholdPct ?? 35
  const [target, setTarget] = useState<number | null>(null)
  const targetPct = target ?? settings?.targetCostPct ?? 30
  const m = price != null ? costMetrics(foodCost, price, vat) : null
  const high = m?.costPct != null && m.costPct > threshold
  const suggestion = suggestedPrice(foodCost, targetPct, vat)

  return (
    <Card className={cn('space-y-4 p-4', className)} aria-live="polite">
      <div className="text-sm font-semibold">{title ?? t('bo.costing.panelTitle')}</div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Metric label={t('bo.costing.foodCost')} value={f.money(foodCost)} strong />
        {m && (
          <>
            <Metric label={t('bo.costing.netPrice')} value={f.money(m.netPrice)} />
            <Metric
              label={t('bo.costing.costPct')}
              value={
                <span className={cn('inline-flex items-center gap-1', high && 'text-destructive')}>
                  {high && <AlertTriangle className="size-4" aria-hidden />}
                  {f.pct(m.costPct)}
                </span>
              }
              strong
            />
            <Metric
              label={t('bo.costing.margin')}
              value={
                <span className={cn(m.margin < 0 && 'text-destructive')}>{f.money(m.margin)}</span>
              }
            />
          </>
        )}
      </dl>

      {m && m.costPct != null && (
        <div
          className={cn(
            'flex items-start gap-2 rounded-lg px-3 py-2 text-xs',
            high ? 'bg-destructive/10 text-destructive' : 'bg-success/10 text-success',
          )}
          role={high ? 'alert' : undefined}
        >
          {high ? (
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
          )}
          {high
            ? t('bo.costing.aboveThresholdHint', { threshold })
            : t('bo.costing.withinThreshold', { threshold })}
        </div>
      )}

      <div className="space-y-2 border-t pt-3">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Lightbulb className="size-3.5" />
          {t('bo.costing.suggestedPrice')}
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {t('bo.costing.target')}
            <Input
              type="number"
              min={5}
              max={80}
              value={targetPct}
              onChange={(e) => setTarget(Number(e.target.value) || null)}
              className="num h-8 w-16"
              aria-label={t('bo.costing.targetPct')}
            />
            %
          </label>
          <div className="num ms-auto text-lg font-semibold">
            {suggestion > 0 ? f.money(suggestion) : '—'}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {vat.inclusive ? t('bo.costing.vatIncluded', { vat: vat.percent }) : null}
        </p>
      </div>
    </Card>
  )
}

function Metric({
  label,
  value,
  strong,
}: {
  label: string
  value: React.ReactNode
  strong?: boolean
}) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn('num mt-0.5', strong ? 'text-lg font-semibold' : 'font-medium')}>
        {value}
      </dd>
    </div>
  )
}
