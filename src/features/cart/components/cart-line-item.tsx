import { AlertCircle, Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch } from '@/app/hooks'
import { FoodImage } from '@/components/storefront/food-image'
import { QuantityStepper } from '@/components/storefront/quantity-stepper'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { describeLine, type PricedLine } from '../hooks/use-cart-summary'
import { lineRemoved, quantityChanged } from '../slice'

interface CartLineItemProps {
  line: PricedLine
  onEdit?: (line: PricedLine) => void
  compact?: boolean
}

export function CartLineItem({ line, onEdit, compact }: CartLineItemProps) {
  const { t } = useTranslation()
  const { localized, pick, currency } = useLocale()
  const dispatch = useAppDispatch()
  const item = line.item
  const name = item ? localized(item) : t('shop.cart.missingItem')

  return (
    <li className={cn('flex gap-3', compact ? 'py-3' : 'py-4')}>
      {!compact && (
        <FoodImage
          image={item?.images[0]}
          alt=""
          sizes="72px"
          className={cn('size-[72px] shrink-0 rounded-xl', line.issue && 'opacity-50 grayscale')}
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className={cn('font-medium leading-snug', compact && 'text-sm')}>{name}</p>
          <p
            className={cn(
              'shrink-0 font-semibold tabular-nums',
              compact && 'text-sm',
              line.issue && 'text-muted-foreground line-through',
            )}
          >
            {currency(line.total)}
          </p>
        </div>
        {item && (
          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
            {describeLine(item, line, pick)}
          </p>
        )}
        {line.note && (
          <p className="mt-0.5 line-clamp-2 text-xs italic text-muted-foreground">“{line.note}”</p>
        )}
        {line.issue && (
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-destructive">
            <AlertCircle className="size-3.5" aria-hidden />
            {t(`shop.cart.issue.${line.issue}`)}
          </p>
        )}
        <div className="mt-2 flex items-center gap-2">
          {line.issue ? (
            <button
              type="button"
              onClick={() => dispatch(lineRemoved(line.key))}
              className="min-h-9 rounded-full px-3 text-sm font-medium text-destructive hover:bg-destructive/10"
            >
              {t('shop.cart.remove')}
            </button>
          ) : (
            <QuantityStepper
              size="sm"
              value={line.quantity}
              removable
              label={t('shop.item.quantityOf', { name })}
              onChange={(quantity) => dispatch(quantityChanged({ key: line.key, quantity }))}
            />
          )}
          {onEdit && item && !line.issue && (
            <button
              type="button"
              onClick={() => onEdit(line)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-primary hover:bg-primary/10"
              aria-label={t('shop.cart.editNamed', { name })}
            >
              <Pencil className="size-3.5" aria-hidden />
              {t('shop.cart.edit')}
            </button>
          )}
        </div>
      </div>
    </li>
  )
}
