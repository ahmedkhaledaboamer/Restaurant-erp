import * as RadioGroup from '@radix-ui/react-radio-group'
import { Bike, ShoppingBag, UtensilsCrossed } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { orderTypeChanged, selectOrderContext } from '@/features/cart/slice'
import { usePublicConfig } from '@/features/settings/api/use-system-config'
import { cn } from '@/lib/utils'
import type { OrderType } from '../schemas/menu.schema'

const ICONS = { delivery: Bike, pickup: ShoppingBag, dineIn: UtensilsCrossed } as const

/** Delivery · Pickup · (Dine-in when this device scanned a table) */
export function OrderTypeSwitch({ className }: { className?: string }) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const context = useAppSelector(selectOrderContext)
  // Settings → Channels & payments can switch delivery, pickup or table ordering off
  const offered = usePublicConfig().data?.orderTypes
  const types = (
    (context.table ? ['delivery', 'pickup', 'dineIn'] : ['delivery', 'pickup']) as OrderType[]
  ).filter((type) => offered?.[type] ?? true)
  const fallback = types[0]
  useEffect(() => {
    if (fallback && !types.includes(context.orderType)) dispatch(orderTypeChanged(fallback))
  }, [fallback, types, context.orderType, dispatch])
  if (types.length === 0) return null

  return (
    <RadioGroup.Root
      value={context.orderType}
      onValueChange={(v) => dispatch(orderTypeChanged(v as OrderType))}
      aria-label={t('shop.orderType.label')}
      orientation="horizontal"
      className={cn(
        'grid w-full gap-1 rounded-2xl bg-muted p-1 sm:inline-grid sm:w-auto',
        types.length === 3 ? 'grid-cols-3' : types.length === 2 ? 'grid-cols-2' : 'grid-cols-1',
        className,
      )}
    >
      {types.map((type) => {
        const Icon = ICONS[type]
        return (
          <RadioGroup.Item
            key={type}
            value={type}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-all hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 data-[state=checked]:bg-background data-[state=checked]:text-foreground data-[state=checked]:shadow-soft sm:px-5"
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">
              {type === 'dineIn' && context.table
                ? t('shop.orderType.table', { number: context.table.number })
                : t(`shop.orderType.${type}`)}
            </span>
          </RadioGroup.Item>
        )
      })}
    </RadioGroup.Root>
  )
}
