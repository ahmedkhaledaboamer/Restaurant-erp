import { AlertTriangle, Check } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import {
  normalizeSelections,
  type Selections,
  unitPrice,
  validateSelections,
} from '@/features/cart/lib/pricing'
import type { MenuItem, OrderType } from '@/features/customer-menu/schemas/menu.schema'
import { Stepper } from '@/features/orders/components/num-pad'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import type { DraftLine } from '../lib/pos-state'

export interface ModifierResult {
  sizeId: string | null
  modifiers: Selections
  quantity: number
  note: string
  allergy: boolean
}

/** Size and options for an item; required groups are checked before it can be added. */
export function ModifierDialog({
  item,
  fulfilment,
  initial,
  onSubmit,
  onClose,
}: {
  item: MenuItem
  fulfilment: OrderType
  initial?: DraftLine
  onSubmit: (result: ModifierResult) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const [sizeId, setSizeId] = useState<string | null>(initial?.sizeId ?? item.sizes[0]?.id ?? null)
  const [selections, setSelections] = useState<Selections>(initial?.modifiers ?? {})
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1)
  const [note, setNote] = useState(initial?.note ?? '')
  const [allergy, setAllergy] = useState(initial?.allergy ?? false)
  const [showIssues, setShowIssues] = useState(false)
  const groupRefs = useRef<Record<string, HTMLFieldSetElement | null>>({})

  const issues = validateSelections(item, sizeId, selections)
  const badGroups = new Set(issues.flatMap((i) => ('groupId' in i ? [i.groupId] : [])))
  const price = unitPrice(item, sizeId, selections, fulfilment)

  const toggle = (groupId: string, optionId: string, max: number) =>
    setSelections((prev) => {
      const chosen = prev[groupId] ?? []
      if (chosen.includes(optionId))
        return { ...prev, [groupId]: chosen.filter((id) => id !== optionId) }
      if (max === 1) return { ...prev, [groupId]: [optionId] }
      if (chosen.length >= max) return prev
      return { ...prev, [groupId]: [...chosen, optionId] }
    })

  const submit = () => {
    if (issues.length) {
      setShowIssues(true)
      const first = issues.find((i) => 'groupId' in i)
      if (first && 'groupId' in first)
        groupRefs.current[first.groupId]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    onSubmit({
      sizeId,
      modifiers: normalizeSelections(selections),
      quantity,
      note: note.trim(),
      allergy,
    })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col gap-0 p-0">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>{localized(item)}</DialogTitle>
          <DialogDescription className="line-clamp-2">
            {item.descriptionEn
              ? localized({ nameEn: item.descriptionEn, nameAr: item.descriptionAr })
              : `#${item.code}`}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {item.sizes.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">{t('pos.modifiers.size')}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {item.sizes.map((size) => (
                  <button
                    key={size.id}
                    type="button"
                    onClick={() => setSizeId(size.id)}
                    aria-pressed={sizeId === size.id}
                    className={cn(
                      'flex min-h-14 flex-col items-start justify-center rounded-xl border px-3 text-start transition',
                      sizeId === size.id
                        ? 'border-primary bg-primary/10 ring-1 ring-primary'
                        : 'bg-card',
                    )}
                  >
                    <span className="font-medium">{localized(size)}</span>
                    <span className="text-sm tabular-nums text-muted-foreground">
                      {currency(fulfilment === 'delivery' ? size.deliveryPrice : size.price)}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {item.modifierGroups.map((group) => {
            const chosen = selections[group.id] ?? []
            const invalid = showIssues && badGroups.has(group.id)
            return (
              <fieldset
                key={group.id}
                ref={(el) => {
                  groupRefs.current[group.id] = el
                }}
                className={cn(
                  'rounded-xl',
                  invalid && 'ring-2 ring-destructive ring-offset-4 ring-offset-popover',
                )}
              >
                <legend className="mb-2 flex w-full flex-wrap items-center gap-2 text-sm font-semibold">
                  {localized(group)}
                  {group.min > 0 ? (
                    <Badge variant={invalid ? 'destructive' : 'warning'}>
                      {group.min === group.max
                        ? t('pos.modifiers.chooseExactly', { count: group.min })
                        : t('pos.modifiers.required')}
                    </Badge>
                  ) : (
                    <Badge variant="muted">
                      {group.max > 1
                        ? t('pos.modifiers.upTo', { count: group.max })
                        : t('pos.modifiers.optional')}
                    </Badge>
                  )}
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {group.options.map((option) => {
                    const on = chosen.includes(option.id)
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={!option.isAvailable}
                        onClick={() => toggle(group.id, option.id, group.max)}
                        aria-pressed={on}
                        className={cn(
                          'flex min-h-12 items-center gap-2 rounded-xl border px-3 text-start text-sm transition disabled:opacity-40',
                          on ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'bg-card',
                        )}
                        data-testid="modifier-option"
                      >
                        <span
                          className={cn(
                            'grid size-5 shrink-0 place-items-center rounded-md border',
                            on && 'border-primary bg-primary text-primary-foreground',
                          )}
                        >
                          {on && <Check className="size-3.5" />}
                        </span>
                        <span className="min-w-0 flex-1 font-medium">{localized(option)}</span>
                        {option.price > 0 && (
                          <span className="text-xs tabular-nums text-muted-foreground">
                            +{currency(option.price)}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            )
          })}
          <div className="space-y-3">
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={140}
              placeholder={t('pos.line.notePlaceholder')}
              className="h-12"
              aria-label={t('pos.line.note')}
            />
            <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border px-3">
              <span className="flex items-center gap-2 text-sm font-medium">
                <AlertTriangle className="size-4 text-destructive" />
                {t('pos.line.allergy')}
              </span>
              <Switch checked={allergy} onCheckedChange={setAllergy} />
            </label>
          </div>
          {showIssues && issues.length > 0 && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {t('pos.modifiers.fixChoices')}
            </p>
          )}
        </div>
        <DialogFooter className="items-center gap-3 border-t px-6 py-4 sm:justify-between">
          <Stepper value={quantity} onChange={setQuantity} label={t('pos.line.quantity')} />
          <Button size="xl" onClick={submit} className="min-w-48" data-testid="modifier-add">
            {initial ? t('pos.modifiers.update') : t('pos.modifiers.add')} ·{' '}
            {currency(price * quantity)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
