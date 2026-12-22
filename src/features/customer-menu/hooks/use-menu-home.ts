import { useAppSelector } from '@/app/hooks'
import { selectOrderContext } from '@/features/cart/slice'

/** Where "back to the menu" goes: the table's menu when ordering dine-in, otherwise /menu. */
export function useMenuHome() {
  const context = useAppSelector(selectOrderContext)
  return context.orderType === 'dineIn' && context.table
    ? ({ to: '/t/$tableToken', params: { tableToken: context.table.token } } as const)
    : ({ to: '/menu' } as const)
}
