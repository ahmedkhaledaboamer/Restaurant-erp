import { ChefHat, ListOrdered, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type ComboOption, Combobox } from '@/components/back-office/combobox'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { EmptyState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { canConvert, convertQty } from '@/features/inventory/lib/units'
import type { MeasureUnit } from '@/features/inventory/schemas/inventory.schema'
import { cn } from '@/lib/utils'
import { grossQty } from '../lib/costing'
import { costLines, defaultLineUnit, lineUnits, newLineId } from '../lib/component-cost'
import type { RecipeComponent, RecipeLine } from '../schemas/recipe.schema'

type Col = 'component' | 'qty' | 'wastage' | 'note'

export const emptyLine = (): RecipeLine => ({
  id: newLineId(),
  kind: 'ingredient',
  refId: '',
  qty: 0,
  unit: 'g',
  wastagePct: 0,
  note: '',
})

/** Lines that are complete enough to save. */
export const completeLines = (lines: RecipeLine[]) => lines.filter((l) => l.refId && l.qty > 0)

/**
 * Bill-of-materials editor. Keyboard: pick a component (type to search, Enter), Tab to the
 * quantity; Enter in any field moves to the same field on the next line (a new line is added at
 * the end). Changing the unit converts the quantity (250 g → 0.25 kg).
 */
export function RecipeBuilder({
  lines,
  onChange,
  components,
  excludePrepId,
  readOnly,
}: {
  lines: RecipeLine[]
  onChange: (lines: RecipeLine[]) => void
  components: RecipeComponent[]
  excludePrepId?: string
  readOnly?: boolean
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const tableRef = useRef<HTMLTableElement>(null)
  const [pendingFocus, setPendingFocus] = useState<{ row: number; col: Col } | null>(null)

  const byKey = useMemo(
    () => new Map(components.map((c) => [`${c.kind}:${c.id}`, c])),
    [components],
  )
  const options = useMemo<ComboOption[]>(
    () =>
      components
        .filter((c) => !(c.kind === 'prep' && c.id === excludePrepId))
        .map((c) => ({
          value: `${c.kind}:${c.id}`,
          label: f.localized(c),
          hint: f.unitCost(c.unitCost, c.unit),
          group: c.kind === 'prep' ? t('bo.recipes.subRecipes') : t('bo.recipes.ingredients'),
          keywords: [c.nameEn, c.nameAr],
          icon: c.kind === 'prep' ? <ChefHat className="size-3.5 text-primary" /> : undefined,
        })),
    [components, excludePrepId, f, t],
  )
  const cost = useMemo(() => costLines(lines, components), [lines, components])

  const focusCell = (row: number, col: Col) => {
    const el = tableRef.current?.querySelector<HTMLElement>(`[data-cell="${row}:${col}"]`)
    el?.focus()
    if (el instanceof HTMLInputElement) el.select()
  }
  useEffect(() => {
    if (!pendingFocus) return
    focusCell(pendingFocus.row, pendingFocus.col)
    setPendingFocus(null)
  }, [pendingFocus, lines.length])

  const update = (i: number, patch: Partial<RecipeLine>) =>
    onChange(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)))
  const addLine = (focusCol: Col = 'component') => {
    onChange([...lines, emptyLine()])
    setPendingFocus({ row: lines.length, col: focusCol })
  }
  const removeLine = (i: number) => onChange(lines.filter((_, k) => k !== i))

  const onEnter = (e: React.KeyboardEvent, row: number, col: Col) => {
    if (e.key !== 'Enter' || e.shiftKey) return
    e.preventDefault()
    if (row + 1 < lines.length) focusCell(row + 1, col)
    else addLine(col === 'component' ? 'component' : 'component')
  }

  const setComponent = (i: number, key: string) => {
    const c = byKey.get(key)
    if (!c) return
    const line = lines[i]!
    const unit = canConvert(line.unit, c.unit) ? line.unit : defaultLineUnit(c)
    update(i, { kind: c.kind, refId: c.id, unit })
  }

  const setUnit = (i: number, unit: MeasureUnit) => {
    const line = lines[i]!
    const qty = canConvert(line.unit, unit) ? convertQty(line.qty, line.unit, unit) : line.qty
    update(i, { unit, qty })
  }

  if (lines.length === 0)
    return (
      <EmptyState
        compact
        icon={ListOrdered}
        title={t('bo.recipes.emptyTitle')}
        description={t('bo.recipes.emptyDescription')}
        action={
          !readOnly && (
            <Button onClick={() => addLine()}>
              <Plus />
              {t('bo.recipes.addLine')}
            </Button>
          )
        }
      />
    )

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border">
        <table ref={tableRef} className="w-full min-w-[760px] text-sm">
          <thead className="bg-muted/60 text-xs text-muted-foreground">
            <tr>
              <th className="w-8 px-2 py-2 text-center font-medium">#</th>
              <th className="px-2 py-2 text-start font-medium">{t('bo.recipes.component')}</th>
              <th className="w-28 px-2 py-2 text-end font-medium">{t('bo.recipes.qty')}</th>
              <th className="w-24 px-2 py-2 text-start font-medium">{t('bo.recipes.unit')}</th>
              <th className="w-24 px-2 py-2 text-end font-medium">{t('bo.recipes.wastage')}</th>
              <th className="px-2 py-2 text-start font-medium">{t('bo.recipes.note')}</th>
              <th className="w-28 px-2 py-2 text-end font-medium">{t('bo.recipes.cost')}</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {lines.map((line, i) => {
              const key = line.refId ? `${line.kind}:${line.refId}` : ''
              const c = byKey.get(key)
              const lc = cost.lines[i]
              const missing = Boolean(line.refId) && (!c || lc?.missing)
              const gross = line.wastagePct > 0 ? grossQty(line.qty, line.wastagePct) : null
              return (
                <tr key={line.id} className="border-t align-top">
                  <td className="num px-2 py-2.5 text-center text-xs text-muted-foreground">
                    {i + 1}
                  </td>
                  <td className="px-2 py-1.5">
                    <Combobox
                      data-cell={`${i}:component`}
                      value={key}
                      onChange={(v) => setComponent(i, v)}
                      onSelected={() => setTimeout(() => focusCell(i, 'qty'), 0)}
                      options={options}
                      disabled={readOnly}
                      placeholder={t('bo.recipes.pickComponent')}
                      aria-label={t('bo.recipes.component')}
                      aria-invalid={missing || undefined}
                      className="h-8"
                    />
                    {missing && (
                      <p className="mt-1 text-xs text-destructive">
                        {t('bo.recipes.missingComponent')}
                      </p>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <Input
                      data-cell={`${i}:qty`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      value={line.qty || ''}
                      disabled={readOnly}
                      onChange={(e) => update(i, { qty: Number(e.target.value) })}
                      onKeyDown={(e) => onEnter(e, i, 'qty')}
                      aria-label={t('bo.recipes.qty')}
                      aria-invalid={Boolean(line.refId) && line.qty <= 0}
                      className="num h-8 text-end"
                    />
                    {gross != null && c && (
                      <p className="num mt-1 text-end text-[11px] text-muted-foreground">
                        {t('bo.recipes.gross', { qty: f.qty(gross, line.unit) })}
                      </p>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <Select
                      value={line.unit}
                      onValueChange={(u) => setUnit(i, u as MeasureUnit)}
                      disabled={readOnly}
                    >
                      <SelectTrigger className="h-8" aria-label={t('bo.recipes.unit')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {lineUnits(c).map((u) => (
                          <SelectItem key={u} value={u}>
                            {f.unit(u)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-2 py-1.5">
                    <Input
                      data-cell={`${i}:wastage`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={90}
                      value={line.wastagePct || ''}
                      placeholder="0"
                      disabled={readOnly}
                      onChange={(e) =>
                        update(i, { wastagePct: Math.min(90, Math.max(0, Number(e.target.value))) })
                      }
                      onKeyDown={(e) => onEnter(e, i, 'wastage')}
                      aria-label={t('bo.recipes.wastage')}
                      className="num h-8 text-end"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <Input
                      data-cell={`${i}:note`}
                      value={line.note}
                      maxLength={120}
                      disabled={readOnly}
                      onChange={(e) => update(i, { note: e.target.value })}
                      onKeyDown={(e) => onEnter(e, i, 'note')}
                      aria-label={t('bo.recipes.note')}
                      className="h-8"
                    />
                  </td>
                  <td className="num px-2 py-2.5 text-end font-medium">
                    {lc && !lc.missing ? f.money(lc.cost) : '—'}
                  </td>
                  <td className="px-1 py-1.5">
                    {!readOnly && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => removeLine(i)}
                        aria-label={t('bo.recipes.removeLine', { index: i + 1 })}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="border-t bg-muted/30 font-semibold">
              <td colSpan={6} className="px-2 py-2 text-end">
                {t('bo.recipes.total')}
              </td>
              <td className="num px-2 py-2 text-end">{f.money(cost.total)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => addLine()}>
            <Plus />
            {t('bo.recipes.addLine')}
          </Button>
          <p className="text-xs text-muted-foreground">{t('bo.recipes.keyboardHint')}</p>
        </div>
      )}
    </div>
  )
}

/** Ordered preparation steps. */
export function StepsEditor({
  steps,
  onChange,
  readOnly,
}: {
  steps: string[]
  onChange: (steps: string[]) => void
  readOnly?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-2">
      {steps.map((step, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="num mt-2 grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
            {i + 1}
          </span>
          <Textarea
            value={step}
            rows={2}
            maxLength={400}
            disabled={readOnly}
            onChange={(e) => onChange(steps.map((s, k) => (k === i ? e.target.value : s)))}
            aria-label={t('bo.recipes.stepN', { n: i + 1 })}
            className={cn('min-h-0 resize-y')}
          />
          {!readOnly && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="mt-1"
              onClick={() => onChange(steps.filter((_, k) => k !== i))}
              aria-label={t('bo.recipes.removeStep', { n: i + 1 })}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      ))}
      {!readOnly && (
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...steps, ''])}>
          <Plus />
          {t('bo.recipes.addStep')}
        </Button>
      )}
    </div>
  )
}
