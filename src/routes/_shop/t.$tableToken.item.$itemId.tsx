import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ItemRouteSheet } from '@/features/customer-menu/components/item-details-sheet'

export const Route = createFileRoute('/_shop/t/$tableToken/item/$itemId')({
  component: TableItemRoute,
})

function TableItemRoute() {
  const { tableToken, itemId } = Route.useParams()
  const navigate = useNavigate()
  return (
    <ItemRouteSheet
      itemId={itemId}
      onClosed={() =>
        void navigate({
          to: '/t/$tableToken',
          params: { tableToken },
          resetScroll: false,
          replace: true,
        })
      }
    />
  )
}
