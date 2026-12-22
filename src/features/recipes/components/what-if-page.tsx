import { Link } from '@tanstack/react-router'
import { ArrowRight, FlaskConical, Play, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Combobox } from '@/components/back-office/combobox'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { CostPct } from '@/features/menu-management/components/item-badges'
import { cn } from '@/lib/utils'
import { useRecipeComponents, useWhatIf } from '../api/use-recipes'
import { RecipesTabs } from './recipes-tabs'

interface Change {
  key: number
  ingredientId: string
  pct: number
}

let seq = 0

/** "What if the price of salmon goes up 15%?" — re-costs every recipe without saving anything. */
export function WhatIfPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const components = useRecipeComponents()
  const whatIf = useWhatIf()
  const [changes, setChanges] = useState<Change[]>([{ key: seq++, ingredientId: '', pct: 10 }])
  const [onlyAffected, setOnlyAffected] = useState(true)

  const options = useMemo(
    () =>
      (components.data ?? [])
        .filter((c) => c.kind === 'ingredient')
        .map((c) => ({
          value: c.id,
          label: f.localized(c),
          hint: f.unitCost(c.unitCost, c.unit),
          keywords: [c.nameEn, c.nameAr],
        })),
    [components.data, f],
  )
  const valid = changes.filter((c) => c.ingredientId && c.pct !== 0)
  const run = () => whatIf.mutate(valid.map(({ ingredientId, pct }) => ({ ingredientId, pct })))
  const update = (key: number, patch: Partial<Change>) =>
    setChanges((all) => all.map((c) => (c.key === key ? { ...c, ...patch } : c)))

  const result = whatIf.data
  const rows = (result?.rows ?? []).filter(
    (r) => !onlyAffected || Math.abs(r.foodCostAfter - r.foodCost) > 0.004,
  )
  const avg = (key: 'costPct' | 'costPctAfter') => {
    const list = (result?.rows ?? []).filter((r) => r[key] != null && r.hasRecipe)
    return list.length ? list.reduce((s, r) => s + (r[key] ?? 0), 0) / list.length : null
  }
  const marginDelta = (result?.rows ?? []).reduce((s, r) => s + (r.marginAfter - r.margin), 0)

  return (
    <>
      <PageHeader
        title={t('nav.recipes')}
        description={t('bo.whatIf.description')}
        breadcrumbs={[
          { label: t('nav.recipes'), to: '/recipes' },
          { label: t('bo.recipes.tabs.whatIf') },
        ]}
      >
        <RecipesTabs active="whatIf" />
      </PageHeader>

      <Card className="mb-6 space-y-3 p-5">
        <h2 className="text-base font-semibold">{t('bo.whatIf.scenario')}</h2>
        {changes.map((c) => (
          <div key={c.key} className="flex flex-wrap items-center gap-2">
            <Combobox
              className="max-w-sm flex-1"
              value={c.ingredientId}
              options={options.filter(
                (o) =>
                  o.value === c.ingredientId || !changes.some((x) => x.ingredientId === o.value),
              )}
              onChange={(id) => update(c.key, { ingredientId: id })}
              placeholder={t('bo.recipes.pickComponent')}
              aria-label={t('bo.common.ingredient')}
            />
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                value={c.pct}
                onChange={(e) => update(c.key, { pct: Number(e.target.value) })}
                onKeyDown={(e) => e.key === 'Enter' && valid.length > 0 && run()}
                className="num w-24 text-end"
                aria-label={t('bo.whatIf.changePct')}
              />
              <span className="text-sm text-muted-foreground">%</span>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setChanges((all) => all.filter((x) => x.key !== c.key))}
              disabled={changes.length === 1}
              aria-label={t('common.remove')}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setChanges((all) => [...all, { key: seq++, ingredientId: '', pct: 10 }])}
          >
            <Plus />
            {t('bo.whatIf.addChange')}
          </Button>
          <Button size="sm" onClick={run} disabled={valid.length === 0} loading={whatIf.isPending}>
            <Play />
            {t('bo.whatIf.run')}
          </Button>
          {result && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                whatIf.reset()
                setChanges([{ key: seq++, ingredientId: '', pct: 10 }])
              }}
            >
              <RotateCcw />
              {t('bo.whatIf.reset')}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t('bo.whatIf.nothingSaved')}</p>
      </Card>

      {!result ? (
        <EmptyState
          icon={FlaskConical}
          title={t('bo.whatIf.emptyTitle')}
          description={t('bo.whatIf.emptyDescription')}
        />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard
              label={t('bo.whatIf.avgCostPct')}
              value={
                <span className="num inline-flex items-center gap-2">
                  {f.pct(avg('costPct'))}
                  <ArrowRight className="size-4 text-muted-foreground rtl:rotate-180" aria-hidden />
                  {f.pct(avg('costPctAfter'))}
                </span>
              }
            />
            <StatCard
              label={t('bo.whatIf.crossing', { threshold: result.threshold })}
              value={f.num(result.crossing, 0)}
              footer={t('bo.whatIf.crossingHint')}
            />
            <StatCard
              label={t('bo.whatIf.marginChange')}
              value={
                <span className={cn('num', marginDelta < 0 && 'text-destructive')}>
                  {f.money(marginDelta)}
                </span>
              }
              footer={t('bo.whatIf.marginHint')}
            />
          </div>
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
              <h2 className="text-sm font-semibold">
                {t('bo.whatIf.impact', { count: rows.length })}
              </h2>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={onlyAffected} onCheckedChange={setOnlyAffected} />
                {t('bo.whatIf.onlyAffected')}
              </label>
            </div>
            <div className="max-h-[60vh] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card text-xs text-muted-foreground shadow-[0_1px_0_hsl(var(--border))]">
                  <tr>
                    <th className="px-4 py-2 text-start font-medium">{t('bo.menu.fields.name')}</th>
                    <th className="px-4 py-2 text-end font-medium">{t('bo.menu.fields.price')}</th>
                    <th className="px-4 py-2 text-end font-medium">{t('bo.whatIf.costBefore')}</th>
                    <th className="px-4 py-2 text-end font-medium">{t('bo.whatIf.costAfter')}</th>
                    <th className="px-4 py-2 text-end font-medium">{t('bo.whatIf.pctBefore')}</th>
                    <th className="px-4 py-2 text-end font-medium">{t('bo.whatIf.pctAfter')}</th>
                    <th className="px-4 py-2 text-end font-medium">{t('bo.whatIf.marginAfter')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const crosses =
                      r.costPct != null &&
                      r.costPctAfter != null &&
                      r.costPct <= result.threshold &&
                      r.costPctAfter > result.threshold
                    return (
                      <tr key={`${r.itemId}:${r.sizeId}`} className="border-t">
                        <td className="px-4 py-2">
                          <Link
                            to="/menu-management/items/$itemId"
                            params={{ itemId: r.itemId }}
                            search={{ tab: 'recipe' }}
                            className="font-medium hover:underline"
                          >
                            {f.pick(r.nameEn, r.nameAr)}
                          </Link>
                          {r.sizeNameEn && (
                            <span className="text-muted-foreground">
                              {' '}
                              · {f.pick(r.sizeNameEn, r.sizeNameAr ?? '')}
                            </span>
                          )}
                          {crosses && (
                            <Badge variant="destructive" className="ms-2">
                              {t('bo.whatIf.crossesBadge')}
                            </Badge>
                          )}
                        </td>
                        <td className="num px-4 py-2 text-end text-muted-foreground">
                          {f.money(r.price)}
                        </td>
                        <td className="num px-4 py-2 text-end text-muted-foreground">
                          {f.money(r.foodCost)}
                        </td>
                        <td className="num px-4 py-2 text-end font-medium">
                          {f.money(r.foodCostAfter)}
                        </td>
                        <td className="px-4 py-2 text-end">
                          <CostPct
                            value={r.costPct}
                            threshold={result.threshold}
                            className="text-muted-foreground"
                          />
                        </td>
                        <td className="px-4 py-2 text-end">
                          <CostPct value={r.costPctAfter} threshold={result.threshold} />
                        </td>
                        <td
                          className={cn(
                            'num px-4 py-2 text-end',
                            r.marginAfter < r.margin && 'text-destructive',
                          )}
                        >
                          {f.money(r.marginAfter)}
                        </td>
                      </tr>
                    )
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                        {t('bo.whatIf.noImpact')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  )
}
