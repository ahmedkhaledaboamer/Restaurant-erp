import { forwardRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { convertQty, stockToPurchase, unitsFor } from '../lib/units'
import type { IngredientLite, MeasureUnit, StockUnit } from '../schemas/inventory.schema'

/** Parses a typed quantity ("1,5" and "1.5" both work); NaN when empty. */
export const parseQty = (raw: string | number | null | undefined) =>
  raw === '' || raw == null ? Number.NaN : Number(String(raw).replace(',', '.'))

interface QtyUnitInputProps {
  qty: string | number
  unit: MeasureUnit
  baseUnit: StockUnit
  onQtyChange: (qty: string) => void
  onUnitChange: (unit: MeasureUnit, convertedQty: string) => void
  invalid?: boolean
  disabled?: boolean
  id?: string
  className?: string
  'aria-label'?: string
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>
  /** data-* attributes go to the number input (keyboard navigation hooks) */
  [data: `data-${string}`]: string | undefined
}

/**
 * Quantity + unit, converting the number when the unit changes (1.5 kg ⇄ 1500 g).
 * Only units of the ingredient's dimension are offered.
 */
export const QtyUnitInput = forwardRef<HTMLInputElement, QtyUnitInputProps>(function QtyUnitInput(
  {
    qty,
    unit,
    baseUnit,
    onQtyChange,
    onUnitChange,
    invalid,
    disabled,
    id,
    className,
    onKeyDown,
    'aria-label': ariaLabel,
    ...data
  },
  ref,
) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const units = unitsFor(baseUnit)

  return (
    <div className={cn('flex min-w-0', className)}>
      <Input
        ref={ref}
        id={id}
        inputMode="decimal"
        value={qty}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-label={ariaLabel ?? t('bo.common.qty')}
        {...data}
        onChange={(e) => onQtyChange(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(e) => e.target.select()}
        className={cn('num min-w-0 text-end', units.length > 1 && 'rounded-e-none')}
      />
      {units.length > 1 ? (
        <Select
          value={unit}
          disabled={disabled}
          onValueChange={(next) => {
            const n = parseQty(qty)
            const converted = Number.isFinite(n)
              ? String(convertQty(n, unit, next as MeasureUnit))
              : String(qty)
            onUnitChange(next as MeasureUnit, converted)
          }}
        >
          <SelectTrigger
            className="w-20 shrink-0 rounded-s-none border-s-0"
            aria-label={t('bo.common.unit')}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {units.map((u) => (
              <SelectItem key={u} value={u}>
                {f.unit(u)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span className="ms-2 flex shrink-0 items-center text-sm text-muted-foreground">
          {f.unit(unit)}
        </span>
      )}
    </div>
  )
})

/** "= 2.5 kg · 0.1 sack" — what an entered quantity means in stock and purchase units. */
export function ConversionHint({
  qty,
  unit,
  ingredient,
  className,
}: {
  qty: string | number
  unit: MeasureUnit
  ingredient: IngredientLite | undefined
  className?: string
}) {
  const f = useBoFormat()
  const n = parseQty(qty)
  if (!ingredient || !Number.isFinite(n) || n <= 0) return null
  let stock: number
  try {
    stock = convertQty(n, unit, ingredient.baseUnit)
  } catch {
    return null
  }
  const packs = stockToPurchase(stock, ingredient.purchaseFactor)
  return (
    <p className={cn('num text-xs text-muted-foreground', className)}>
      = {f.stockQty(stock, ingredient.baseUnit)}
      {ingredient.purchaseUnit !== unit && ` · ${f.qty(packs, ingredient.purchaseUnit, 2)}`}
      {` · ${f.money(stock * ingredient.avgCost)}`}
    </p>
  )
}
