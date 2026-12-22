import { useNavigate } from '@tanstack/react-router'
import { PackageCheck, Sparkles, Truck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import { parseQty } from '@/features/inventory/components/qty-unit-input'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { useDraftFromReorder, useReorder } from '../api/use-purchasing'
import { poTotals } from '../lib/po-totals'
import type { ReorderSuggestion } from '../schemas/purchasing.schema'
import { PurchasingTabs } from './purchasing-tabs'

const NO_SUPPLIER = '__none'
type LineState = { selected: boolean; qty: string; supplierId: string | null }

/** Ingredients at or below their reorder point → one draft PO per supplier in one click. */
export function ReorderPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const go = useNavigate()
  const options = useInventoryOptions()
  const canCreate = usePermission('purchasing.create')
  const query = useReorder()
  const draft = useDraftFromReorder()
  const [lines, setLines] = useState<Record<string, LineState>>({})

  useEffect(() => {
    if (!query.data) return
    setLines((prev) =>
      Object.fromEntries(
        query.data.map((s) => [
          s.ingredientId,
          prev[s.ingredientId] ?? {
            selected: true,
            qty: String(s.suggestedQty),
            supplierId: s.supplierId,
          },
        ]),
      ),
    )
  }, [query.data])

  const groups = useMemo(() => {
    const map = new Map<string, ReorderSuggestion[]>()
    for (const s of query.data ?? []) {
      const key = lines[s.ingredientId]?.supplierId ?? s.supplierId ?? NO_SUPPLIER
      map.set(key, [...(map.get(key) ?? []), s])
    }
    return [...map.entries()].sort((a, b) =>
      a[0] === NO_SUPPLIER ? 1 : b[0] === NO_SUPPLIER ? -1 : 0,
    )
  }, [query.data, lines])

  const chosen = (query.data ?? []).filter((s) => {
    const l = lines[s.ingredientId]
    return l?.selected && l.supplierId && parseQty(l.qty) > 0
  })
  const supplierCount = new Set(chosen.map((s) => lines[s.ingredientId]!.supplierId)).size
  const set = (id: string, patch: Partial<LineState>) =>
    setLines((all) => ({ ...all, [id]: { ...all[id]!, ...patch } }))

  const create = () =>
    draft.mutate(
      chosen.map((s) => ({
        ingredientId: s.ingredientId,
        qty: parseQty(lines[s.ingredientId]!.qty),
        supplierId: lines[s.ingredientId]!.supplierId,
      })),
      { onSuccess: () => void go({ to: '/purchasing', search: { status: 'draft' } }) },
    )

  return (
    <>
      <PageHeader
        title={t('nav.purchasing')}
        description={t('bo.reorder.description')}
        breadcrumbs={[
          { label: t('nav.purchasing'), to: '/purchasing' },
          { label: t('bo.purchasing.tabs.reorder') },
        ]}
        actions={
          canCreate && (
            <Button onClick={create} disabled={!chosen.length} loading={draft.isPending}>
              <Sparkles />
              {t('bo.reorder.create', { count: supplierCount })}
            </Button>
          )
        }
      >
        <PurchasingTabs active="reorder" />
      </PageHeader>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : !query.data.length ? (
        <Card>
          <EmptyState
            icon={PackageCheck}
            title={t('bo.reorder.emptyTitle')}
            description={t('bo.reorder.emptyDescription')}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {groups.map(([supplierId, items]) => {
            const selected = items.filter((s) => lines[s.ingredientId]?.selected)
            const totals = poTotals(
              selected.map((s) => ({
                qty: parseQty(lines[s.ingredientId]?.qty) || 0,
                unitPrice: s.lastPrice,
              })),
            )
            return (
              <Card key={supplierId} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                  <h2 className="flex items-center gap-2 font-semibold">
                    <Truck className="size-4 text-muted-foreground" />
                    {supplierId === NO_SUPPLIER
                      ? t('bo.reorder.noSupplier')
                      : options.supplierName(supplierId)}
                  </h2>
                  <span className="num text-sm text-muted-foreground">
                    {t('bo.reorder.groupTotal', {
                      count: selected.length,
                      total: f.money(totals.total),
                    })}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">
                          <span className="sr-only">{t('table.selectRow')}</span>
                        </TableHead>
                        <TableHead className="min-w-48">{t('bo.common.ingredient')}</TableHead>
                        <TableHead className="text-end">{t('bo.reorder.onHand')}</TableHead>
                        <TableHead className="text-end">{t('bo.reorder.onOrder')}</TableHead>
                        <TableHead className="text-end">{t('bo.reorder.reorderPoint')}</TableHead>
                        <TableHead className="min-w-36">{t('bo.reorder.orderQty')}</TableHead>
                        <TableHead className="text-end">{t('bo.reorder.lastPrice')}</TableHead>
                        <TableHead className="text-end">{t('bo.reorder.lineTotal')}</TableHead>
                        <TableHead className="min-w-44">{t('bo.common.supplier')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((s) => {
                        const l = lines[s.ingredientId]
                        const qty = parseQty(l?.qty)
                        return (
                          <TableRow
                            key={s.ingredientId}
                            className={cn(!l?.selected && 'opacity-60')}
                          >
                            <TableCell>
                              <Checkbox
                                checked={l?.selected ?? false}
                                onCheckedChange={(v) =>
                                  set(s.ingredientId, { selected: v === true })
                                }
                                aria-label={t('bo.reorder.include', {
                                  name: f.pick(s.nameEn, s.nameAr),
                                })}
                              />
                            </TableCell>
                            <TableCell>
                              <div className="font-medium">{f.pick(s.nameEn, s.nameAr)}</div>
                              <div className="font-mono text-xs text-muted-foreground">{s.sku}</div>
                            </TableCell>
                            <TableCell
                              className={cn(
                                'num whitespace-nowrap text-end',
                                s.onHand <= 0 && 'font-medium text-destructive',
                              )}
                            >
                              {f.stockQty(s.onHand, s.baseUnit)}
                            </TableCell>
                            <TableCell className="num whitespace-nowrap text-end text-muted-foreground">
                              {s.onOrder ? f.stockQty(s.onOrder, s.baseUnit) : '—'}
                            </TableCell>
                            <TableCell className="num whitespace-nowrap text-end text-muted-foreground">
                              {f.stockQty(s.minStock, s.baseUnit)}
                            </TableCell>
                            <TableCell>
                              <Input
                                value={l?.qty ?? ''}
                                inputMode="decimal"
                                aria-label={t('bo.reorder.orderQty')}
                                aria-invalid={l?.selected && !(qty > 0) ? true : undefined}
                                onChange={(e) => set(s.ingredientId, { qty: e.target.value })}
                                trailing={<span className="text-xs">{f.unit(s.purchaseUnit)}</span>}
                                className="num text-end"
                              />
                            </TableCell>
                            <TableCell className="num whitespace-nowrap text-end text-muted-foreground">
                              {f.money(s.lastPrice)}
                            </TableCell>
                            <TableCell className="num whitespace-nowrap text-end font-medium">
                              {qty > 0 ? f.money(qty * s.lastPrice) : '—'}
                            </TableCell>
                            <TableCell>
                              <Select
                                value={l?.supplierId ?? NO_SUPPLIER}
                                onValueChange={(v) =>
                                  set(s.ingredientId, { supplierId: v === NO_SUPPLIER ? null : v })
                                }
                              >
                                <SelectTrigger
                                  aria-label={t('bo.common.supplier')}
                                  aria-invalid={l?.selected && !l.supplierId ? true : undefined}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={NO_SUPPLIER}>
                                    {t('bo.reorder.chooseSupplier')}
                                  </SelectItem>
                                  {options.supplierOptions.map((o) => (
                                    <SelectItem key={o.value} value={o.value}>
                                      {o.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              </Card>
            )
          })}
          <p className="text-xs text-muted-foreground">{t('bo.reorder.hint')}</p>
        </div>
      )}
    </>
  )
}
