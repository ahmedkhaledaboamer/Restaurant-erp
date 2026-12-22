import { Plus } from 'lucide-react'
import { m } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { QuantityStepper } from '@/components/storefront/quantity-stepper'
import { lineAdded, quantityChanged, selectActiveCart } from '@/features/cart/slice'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { useOpenItem } from '../hooks/menu-mode'
import { isQuickAdd } from '../lib/availability'
import type { MenuItem } from '../schemas/menu.schema'
import { haptic } from '@/components/storefront/haptic'

/**
 * "Add" that turns into a stepper once the item is in the cart. Items with required choices
 * (size, bread…) open the details sheet instead; "−" takes one off the latest variant.
 */
export function AddControl({ item, className }: { item: MenuItem; className?: string }) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const dispatch = useAppDispatch()
  const openItem = useOpenItem()
  const lines = useAppSelector(selectActiveCart).lines.filter((l) => l.itemId === item.id)
  const quantity = lines.reduce((sum, l) => sum + l.quantity, 0)
  const quick = isQuickAdd(item)

  const addOne = () => {
    if (!quick) return void openItem(item.id)
    dispatch(lineAdded({ itemId: item.id, sizeId: null, modifiers: {}, quantity: 1, note: '' }))
    haptic(8)
  }

  if (quantity === 0)
    return (
      <m.button
        type="button"
        whileTap={{ scale: 0.92 }}
        onClick={addOne}
        className={cn(
          'inline-flex h-11 items-center gap-1.5 rounded-full bg-background px-4 text-sm font-semibold text-primary shadow-card ring-1 ring-primary/15 transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
          className,
        )}
        aria-label={t('shop.item.addNamed', { name: localized(item) })}
      >
        <Plus className="size-4" aria-hidden />
        {t('shop.item.add')}
      </m.button>
    )

  const last = lines.at(-1)!
  return (
    <m.div
      initial={{ scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={className}
    >
      <QuantityStepper
        value={quantity}
        removable
        label={t('shop.item.quantityOf', { name: localized(item) })}
        onChange={(next) => {
          if (next > quantity) addOne()
          else dispatch(quantityChanged({ key: last.key, quantity: last.quantity - 1 }))
        }}
      />
    </m.div>
  )
}
