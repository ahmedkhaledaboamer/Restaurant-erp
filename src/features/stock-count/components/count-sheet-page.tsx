import { getRouteApi, Link } from '@tanstack/react-router'
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  CloudUpload,
  EyeOff,
  Printer,
  RotateCcw,
  Save,
  Search,
  Send,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PrintSheet, PrintTable, printA4 } from '@/components/back-office/print-sheet'
import { Segmented } from '@/components/back-office/segmented'
import { StatusBadge } from '@/components/back-office/status-badge'
import { type BoFormat, useBoFormat } from '@/components/back-office/use-bo-format'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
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
import {
  useCountAction,
  useSaveCountLines,
  useStockCount,
} from '@/features/inventory/api/use-inventory'
import {
  type InventoryOptions,
  useInventoryOptions,
} from '@/features/inventory/api/use-inventory-options'
import { parseQty } from '@/features/inventory/components/qty-unit-input'
import { convertQty, roundQty } from '@/features/inventory/lib/units'
import type {
  IngredientLite,
  MeasureUnit,
  StockUnit,
} from '@/features/inventory/schemas/inventory.schema'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import type { CountLine, StockCountDetail } from '../schemas/count.schema'

const routeApi = getRouteApi('/_app/inventory/counts/$countId')
const AUTOSAVE_MS = 1200

type Draft = { packs: string; loose: string }
const lineKey = (l: { ingredientId: string; storeId: string }) => `${l.ingredientId}|${l.storeId}`

/** Unit a loose quantity is counted in (kg, l or pieces). */
const looseUnit = (base: StockUnit): MeasureUnit =>
  base === 'g' ? 'kg' : base === 'ml' ? 'l' : 'piece'
/** Packs are worth counting separately only when the pack is not just a kg / l / piece. */
const usesPacks = (ing: IngredientLite | undefined) =>
  Boolean(ing && !['kg', 'l', 'piece'].includes(ing.purchaseUnit) && ing.purchaseFactor > 1)

/** Counted stock units from the two inputs; null = not counted, NaN = invalid. */
function draftQty(draft: Draft | undefined, ing: IngredientLite | undefined): number | null {
  if (!draft || !ing) return null
  const packsEmpty = draft.packs.trim() === ''
  const looseEmpty = draft.loose.trim() === ''
  if (packsEmpty && looseEmpty) return null
  const packs = packsEmpty ? 0 : parseQty(draft.packs)
  const loose = looseEmpty ? 0 : parseQty(draft.loose)
  if (!Number.isFinite(packs) || !Number.isFinite(loose) || packs < 0 || loose < 0)
    return Number.NaN
  return roundQty(
    packs * ing.purchaseFactor + convertQty(loose, looseUnit(ing.baseUnit), ing.baseUnit),
  )
}

const initialDraft = (line: CountLine, ing: IngredientLite | undefined): Draft => {
  if (line.countedQty === null || !ing) return { packs: '', loose: '' }
  return {
    packs: '',
    loose: String(convertQty(line.countedQty, ing.baseUnit, looseUnit(ing.baseUnit))),
  }
}

export function CountSheetPage() {
  const { countId } = routeApi.useParams()
  const query = useStockCount(countId)
  const options = useInventoryOptions()
  if (query.isPending || options.isPending)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-1/2" />
        <Skeleton className="h-[480px] w-full" />
      </div>
    )
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return <CountSheet key={countId} count={query.data} options={options} />
}

function CountSheet({ count, options }: { count: StockCountDetail; options: InventoryOptions }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const confirm = useConfirm()
  const canCount = usePermission(['inventory.count', 'inventory.edit'], 'any')
  const canApprove = usePermission('inventory.approve')
  const save = useSaveCountLines()
  const action = useCountAction()
  const editable = count.status === 'inProgress' && canCount
  const showSystem = !count.systemHidden

  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(
      count.lines.map((l) => [lineKey(l), initialDraft(l, options.ingredient(l.ingredientId))]),
    ),
  )
  const dirty = useRef(new Set<string>())
  const latest = useRef(drafts)
  useEffect(() => {
    latest.current = drafts
  }, [drafts])
  const [saveState, setSaveState] = useState<'idle' | 'pending' | 'saving' | 'saved' | 'error'>(
    'idle',
  )
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const [store, setStore] = useState<string>('all')
  const [q, setQ] = useState('')
  const [onlyOpen, setOnlyOpen] = useState(false)

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    if (!dirty.current.size) return true
    const keys = [...dirty.current]
    const snapshot = new Map(keys.map((k) => [k, drafts[k]]))
    const lines = keys.flatMap((key) => {
      const [ingredientId = '', storeId = ''] = key.split('|')
      const qty = draftQty(drafts[key], options.ingredient(ingredientId))
      if (qty !== null && Number.isNaN(qty)) return []
      return [{ ingredientId, storeId, countedQty: qty }]
    })
    if (!lines.length) return false
    setSaveState('saving')
    try {
      await save.mutateAsync({ id: count.id, lines })
      // A line edited again while saving stays dirty for the next round
      for (const l of lines) {
        const key = lineKey(l)
        if (latest.current[key] === snapshot.get(key)) dirty.current.delete(key)
      }
      setSaveState(dirty.current.size ? 'pending' : 'saved')
      setSavedAt(new Date())
      return dirty.current.size === 0
    } catch {
      setSaveState('error')
      return false
    }
  }, [drafts, options, save, count.id])

  // Debounced autosave: the count can be resumed on any device
  useEffect(() => {
    if (saveState !== 'pending') return
    timer.current = window.setTimeout(() => void flush(), AUTOSAVE_MS)
    return () => window.clearTimeout(timer.current)
  }, [drafts, saveState, flush])

  const setDraft = (key: string, patch: Partial<Draft>) => {
    setDrafts((d) => ({ ...d, [key]: { ...(d[key] ?? { packs: '', loose: '' }), ...patch } }))
    dirty.current.add(key)
    setSaveState('pending')
  }

  const rows = useMemo(
    () =>
      count.lines.map((line) => {
        const ing = options.ingredient(line.ingredientId)
        const key = lineKey(line)
        const counted = editable ? draftQty(drafts[key], ing) : line.countedQty
        const variance =
          counted === null || Number.isNaN(counted) || !showSystem ? null : counted - line.systemQty
        return {
          line,
          ing,
          key,
          counted,
          variance,
          varianceValue: variance === null ? null : variance * line.unitCost,
        }
      }),
    [count.lines, options, drafts, editable, showSystem],
  )
  const countedCount = rows.filter((r) => r.counted !== null && !Number.isNaN(r.counted)).length
  const invalidCount = rows.filter((r) => r.counted !== null && Number.isNaN(r.counted)).length

  const filtered = rows
    .filter((r) => store === 'all' || r.line.storeId === store)
    .filter((r) => !onlyOpen || r.counted === null)
    .filter((r) => {
      const needle = q.trim().toLowerCase()
      return (
        !needle ||
        !r.ing ||
        [r.ing.nameEn, r.ing.nameAr, r.ing.sku].some((s) => s.toLowerCase().includes(needle))
      )
    })
    .sort(
      (a, b) =>
        (a.ing?.category ?? '').localeCompare(b.ing?.category ?? '') ||
        f.localized(a.ing).localeCompare(f.localized(b.ing)),
    )

  const focusRow = (index: number) =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-count-row="${index}"]`)?.focus(),
    )

  const submit = async () => {
    if (!(await flush()) && dirty.current.size) return
    if (countedCount < rows.length) {
      await confirm({
        title: t('bo.counts.sheet.incompleteTitle'),
        description: t('bo.counts.sheet.incompleteDescription', {
          count: rows.length - countedCount,
        }),
        confirmLabel: t('common.done'),
      })
      setOnlyOpen(true)
      return
    }
    const ok = await confirm({
      title: t('bo.counts.sheet.submitTitle'),
      description: t('bo.counts.sheet.submitDescription'),
      confirmLabel: t('bo.counts.sheet.submit'),
    })
    if (ok) action.mutate({ id: count.id, action: 'submit' })
  }

  const run = async (kind: 'approve' | 'reopen' | 'cancel') => {
    const totals = summarize(rows)
    const ok = await confirm(
      kind === 'approve'
        ? {
            title: t('bo.counts.sheet.approveTitle', { number: count.number }),
            description: t('bo.counts.sheet.approveDescription', {
              count: totals.changed,
              value: f.money(totals.net),
            }),
            confirmLabel: t('bo.counts.sheet.approve'),
          }
        : kind === 'cancel'
          ? {
              title: t('bo.counts.sheet.cancelTitle', { number: count.number }),
              description: t('bo.counts.sheet.cancelDescription'),
              confirmLabel: t('bo.counts.sheet.cancel'),
              destructive: true,
            }
          : {
              title: t('bo.counts.sheet.reopenTitle'),
              description: t('bo.counts.sheet.reopenDescription'),
              confirmLabel: t('bo.counts.sheet.reopen'),
            },
    )
    if (ok) action.mutate({ id: count.id, action: kind })
  }

  const print = () =>
    printA4(
      <PrintSheet
        title={`${count.number} · ${count.name}`}
        subtitle={t(`bo.counts.types.${count.type}`)}
        meta={[
          { label: t('bo.counts.stores'), value: count.storeIds.map(options.storeName).join(', ') },
          { label: t('bo.common.date'), value: f.dateTime(count.createdAt) },
          { label: t('bo.common.by'), value: count.createdByName },
        ]}
        footer={t('bo.counts.sheet.printFooter')}
      >
        <PrintTable
          head={[
            '#',
            t('bo.common.ingredient'),
            'SKU',
            t('bo.common.store'),
            ...(showSystem ? [t('bo.counts.sheet.system')] : []),
            t('bo.counts.sheet.counted'),
          ]}
          numeric={showSystem ? [4, 5] : [4]}
          rows={filtered.map((r, i) => [
            String(i + 1),
            f.localized(r.ing),
            r.ing?.sku ?? '',
            options.storeName(r.line.storeId),
            ...(showSystem ? [r.ing ? f.stockQty(r.line.systemQty, r.ing.baseUnit) : ''] : []),
            r.counted !== null && !Number.isNaN(r.counted) && r.ing
              ? f.stockQty(r.counted, r.ing.baseUnit)
              : '____________',
          ])}
        />
      </PrintSheet>,
    )

  const storeOptions = [
    { value: 'all', label: t('bo.common.allStores') },
    ...count.storeIds.map((id) => ({ value: id, label: options.storeName(id) })),
  ]

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{count.number}</span>
            <StatusBadge domain="count" status={count.status} />
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            {count.name} · {t(`bo.counts.types.${count.type}`)}
            {count.blind && (
              <Badge variant="muted">
                <EyeOff />
                {t('bo.counts.blind')}
              </Badge>
            )}
          </span>
        }
        breadcrumbs={[
          { label: t('nav.inventory'), to: '/inventory' },
          { label: t('bo.inventory.tabs.counts'), to: '/inventory/counts' },
          { label: count.number },
        ]}
        actions={
          <>
            <Button variant="ghost" asChild>
              <Link to="/inventory/counts" aria-label={t('common.back')}>
                <ArrowLeft className="rtl:rotate-180" />
                <span className="hidden xl:inline">{t('common.back')}</span>
              </Link>
            </Button>
            <Button variant="outline" onClick={print} aria-label={t('bo.common.print')}>
              <Printer />
              <span className="hidden xl:inline">{t('bo.common.print')}</span>
            </Button>
            {editable && (
              <>
                <Button
                  variant="outline"
                  onClick={() => void flush()}
                  disabled={saveState !== 'pending' && saveState !== 'error'}
                  aria-label={t('common.save')}
                >
                  <Save />
                  <span className="hidden xl:inline">{t('common.save')}</span>
                </Button>
                <Button onClick={() => void submit()} loading={action.isPending}>
                  <Send />
                  {t('bo.counts.sheet.submit')}
                </Button>
              </>
            )}
            {count.status === 'submitted' && canCount && (
              <Button variant="outline" onClick={() => void run('reopen')}>
                <RotateCcw />
                {t('bo.counts.sheet.reopen')}
              </Button>
            )}
            {count.status === 'submitted' && canApprove && (
              <Button onClick={() => void run('approve')} loading={action.isPending}>
                <ClipboardCheck />
                {t('bo.counts.sheet.approve')}
              </Button>
            )}
            {(count.status === 'inProgress' || count.status === 'submitted') && canCount && (
              <Button
                variant="ghost"
                className="text-destructive"
                onClick={() => void run('cancel')}
                aria-label={t('bo.counts.sheet.cancel')}
              >
                <Ban />
                <span className="hidden xl:inline">{t('bo.counts.sheet.cancel')}</span>
              </Button>
            )}
          </>
        }
      />

      {count.status === 'inProgress' ? (
        <>
          <Card className="sticky top-14 z-10 mb-4 flex flex-wrap items-center gap-3 p-3">
            <div className="flex min-w-40 flex-1 items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${(countedCount / Math.max(1, rows.length)) * 100}%` }}
                />
              </div>
              <span className="num shrink-0 text-sm font-medium">
                {t('bo.counts.sheet.progress', { counted: countedCount, total: rows.length })}
              </span>
            </div>
            <SaveIndicator state={saveState} savedAt={savedAt} f={f} />
            {invalidCount > 0 && (
              <Badge variant="destructive">
                {t('bo.counts.sheet.invalid', { count: invalidCount })}
              </Badge>
            )}
          </Card>

          <div className="mb-3 flex flex-wrap items-center gap-3">
            {count.storeIds.length > 1 && (
              <Segmented
                value={store}
                onChange={setStore}
                options={storeOptions}
                aria-label={t('bo.common.store')}
              />
            )}
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('bo.counts.sheet.search')}
              aria-label={t('bo.counts.sheet.search')}
              leading={<Search className="size-4" />}
              className="w-64"
            />
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={onlyOpen} onCheckedChange={setOnlyOpen} />
              {t('bo.counts.sheet.onlyOpen')}
            </label>
          </div>

          {!editable && (
            <p className="mb-3 rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              {t('bo.counts.sheet.readOnly')}
            </p>
          )}

          <Card className="divide-y overflow-hidden">
            {filtered.length === 0 ? (
              <EmptyState compact icon={CheckCircle2} title={t('bo.counts.sheet.allCounted')} />
            ) : (
              filtered.map((r, index) => {
                const ing = r.ing
                const prev = filtered[index - 1]
                const newGroup = !prev || prev.ing?.category !== ing?.category
                const draft = drafts[r.key] ?? { packs: '', loose: '' }
                const packs = usesPacks(ing)
                const invalid = r.counted !== null && Number.isNaN(r.counted)
                return (
                  <div key={r.key}>
                    {newGroup && (
                      <div className="bg-muted/50 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {ing ? options.categoryLabel(ing.category) : '—'}
                      </div>
                    )}
                    <div
                      className={cn(
                        'grid items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto]',
                        r.counted !== null && !invalid && 'bg-success/[0.03]',
                      )}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {f.localized(ing) || r.line.ingredientId}
                        </div>
                        <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                          <span className="font-mono">{ing?.sku}</span>
                          {count.storeIds.length > 1 && (
                            <span>{options.storeName(r.line.storeId)}</span>
                          )}
                          {showSystem && ing && (
                            <span className="num">
                              {t('bo.counts.sheet.systemLine', {
                                qty: f.stockQty(r.line.systemQty, ing.baseUnit),
                              })}
                            </span>
                          )}
                          {packs && ing && (
                            <span className="num">
                              {t('bo.inventory.ingredient.factorHint', {
                                pack: f.qty(1, ing.purchaseUnit, 0),
                                qty: f.stockQty(ing.purchaseFactor, ing.baseUnit),
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        {packs && ing && (
                          <CountInput
                            value={draft.packs}
                            unit={f.unit(ing.purchaseUnit)}
                            label={t('bo.counts.sheet.packsOf', {
                              name: f.localized(ing),
                              unit: f.unit(ing.purchaseUnit),
                            })}
                            disabled={!editable}
                            invalid={invalid}
                            onChange={(v) => setDraft(r.key, { packs: v })}
                            data-count-row={index}
                            onEnter={() => focusRow(index + 1)}
                          />
                        )}
                        {ing && (
                          <CountInput
                            value={draft.loose}
                            unit={f.unit(looseUnit(ing.baseUnit))}
                            label={t('bo.counts.sheet.looseOf', {
                              name: f.localized(ing),
                              unit: f.unit(looseUnit(ing.baseUnit)),
                            })}
                            disabled={!editable}
                            invalid={invalid}
                            onChange={(v) => setDraft(r.key, { loose: v })}
                            data-count-row={packs ? undefined : index}
                            onEnter={() => focusRow(index + 1)}
                          />
                        )}
                        <div className="num w-28 text-end text-sm">
                          {r.counted === null ? (
                            <span className="text-muted-foreground">—</span>
                          ) : invalid ? (
                            <span className="text-destructive">
                              {t('bo.counts.sheet.invalidValue')}
                            </span>
                          ) : (
                            <>
                              <div className="font-medium">
                                {f.stockQty(r.counted, ing!.baseUnit)}
                              </div>
                              {r.variance !== null && Math.abs(r.variance) > 1e-6 && (
                                <div
                                  className={cn(
                                    'text-xs',
                                    r.variance < 0 ? 'text-destructive' : 'text-success',
                                  )}
                                >
                                  {r.variance > 0 ? '+' : '−'}
                                  {f.stockQty(Math.abs(r.variance), ing!.baseUnit)}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </Card>
        </>
      ) : (
        <Review count={count} rows={rows} options={options} />
      )}
    </>
  )
}

function CountInput({
  value,
  unit,
  label,
  disabled,
  invalid,
  onChange,
  onEnter,
  ...data
}: {
  value: string
  unit: string
  label: string
  disabled?: boolean
  invalid?: boolean
  onChange: (v: string) => void
  onEnter: () => void
  'data-count-row'?: number
}) {
  return (
    <Input
      value={value}
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          onEnter()
        }
      }}
      trailing={<span className="text-xs">{unit}</span>}
      className="num h-11 w-32 text-end text-base"
      {...data}
    />
  )
}

function SaveIndicator({
  state,
  savedAt,
  f,
}: {
  state: string
  savedAt: Date | null
  f: BoFormat
}) {
  const { t } = useTranslation()
  if (state === 'saving')
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
        <CloudUpload className="size-3.5 animate-pulse" />
        {t('bo.counts.sheet.saving')}
      </span>
    )
  if (state === 'pending')
    return (
      <span className="text-xs text-muted-foreground" role="status">
        {t('bo.counts.sheet.unsaved')}
      </span>
    )
  if (state === 'error')
    return (
      <span className="text-xs text-destructive" role="status">
        {t('bo.counts.sheet.saveFailed')}
      </span>
    )
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
      <CheckCircle2 className="size-3.5 text-success" />
      {savedAt
        ? t('bo.counts.sheet.savedAt', { time: f.dateTime(savedAt) })
        : t('bo.counts.sheet.resumeHint')}
    </span>
  )
}

type SheetRow = {
  line: CountLine
  ing: IngredientLite | undefined
  key: string
  counted: number | null
  variance: number | null
  varianceValue: number | null
}

function summarize(rows: SheetRow[]) {
  let gains = 0
  let losses = 0
  let changed = 0
  for (const r of rows) {
    const v = r.varianceValue ?? 0
    if (Math.abs(r.variance ?? 0) > 1e-6) changed++
    if (v > 0) gains += v
    else losses += v
  }
  return { gains, losses, net: gains + losses, changed }
}

/** Submitted / approved: lines sorted by the money at stake, biggest first. */
function Review({
  count,
  rows,
  options,
}: {
  count: StockCountDetail
  rows: SheetRow[]
  options: InventoryOptions
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const [onlyChanged, setOnlyChanged] = useState(true)
  const totals = summarize(rows)
  const sorted = rows
    .filter((r) => !onlyChanged || Math.abs(r.variance ?? 0) > 1e-6)
    .sort((a, b) => Math.abs(b.varianceValue ?? 0) - Math.abs(a.varianceValue ?? 0))

  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('bo.counts.review.net')}
          value={
            <span className={cn(totals.net < 0 && 'text-destructive')}>
              {totals.net > 0 ? '+' : totals.net < 0 ? '−' : ''}
              {f.money(Math.abs(totals.net))}
            </span>
          }
          icon={ClipboardCheck}
          footer={
            count.status === 'approved'
              ? t('bo.counts.review.approvedBy', {
                  name: count.approvedByName,
                  date: f.dateTime(count.approvedAt),
                })
              : t('bo.counts.review.pending')
          }
        />
        <StatCard
          label={t('bo.counts.review.losses')}
          value={f.money(Math.abs(totals.losses))}
          icon={TrendingDown}
        />
        <StatCard
          label={t('bo.counts.review.gains')}
          value={f.money(totals.gains)}
          icon={TrendingUp}
        />
        <StatCard
          label={t('bo.counts.review.changed')}
          value={f.num(totals.changed, 0)}
          icon={CheckCircle2}
          footer={t('bo.counts.review.ofLines', { count: rows.length })}
        />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <h2 className="text-base font-semibold">{t('bo.counts.review.title')}</h2>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={onlyChanged} onCheckedChange={setOnlyChanged} />
            {t('bo.counts.review.onlyChanged')}
          </label>
        </div>
        {sorted.length === 0 ? (
          <EmptyState compact icon={CheckCircle2} title={t('bo.counts.review.noVariance')} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-48">{t('bo.common.ingredient')}</TableHead>
                  <TableHead>{t('bo.common.store')}</TableHead>
                  <TableHead className="text-end">{t('bo.counts.sheet.system')}</TableHead>
                  <TableHead className="text-end">{t('bo.counts.sheet.counted')}</TableHead>
                  <TableHead className="text-end">{t('bo.counts.review.variance')}</TableHead>
                  <TableHead className="text-end">{t('bo.counts.review.varianceValue')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((r) => {
                  const unit = r.ing?.baseUnit ?? 'g'
                  const v = r.variance ?? 0
                  const value = r.varianceValue ?? 0
                  return (
                    <TableRow key={r.key}>
                      <TableCell className="font-medium">
                        {f.localized(r.ing) || r.line.ingredientId}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {options.storeName(r.line.storeId)}
                      </TableCell>
                      <TableCell className="num whitespace-nowrap text-end text-muted-foreground">
                        {f.stockQty(r.line.systemQty, unit)}
                      </TableCell>
                      <TableCell className="num whitespace-nowrap text-end">
                        {r.counted === null ? '—' : f.stockQty(r.counted, unit)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'num whitespace-nowrap text-end',
                          v < 0 ? 'text-destructive' : v > 0 && 'text-success',
                        )}
                      >
                        {v > 0 ? '+' : v < 0 ? '−' : ''}
                        {f.stockQty(Math.abs(v), unit)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'num whitespace-nowrap text-end font-medium',
                          value < 0 ? 'text-destructive' : value > 0 && 'text-success',
                        )}
                      >
                        {value > 0 ? '+' : value < 0 ? '−' : ''}
                        {f.money(Math.abs(value))}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </>
  )
}
