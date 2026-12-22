import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ItemRouteSheet } from '@/features/customer-menu/components/item-details-sheet'

export const Route = createFileRoute('/_shop/menu/item/$itemId')({
  component: MenuItemRoute,
})

function MenuItemRoute() {
  const { itemId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <ItemRouteSheet
      itemId={itemId}
      onClosed={() => void navigate({ to: '/menu', resetScroll: false, replace: true })}
    />
  )
}
