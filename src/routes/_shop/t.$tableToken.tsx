import { createFileRoute, Outlet } from '@tanstack/react-router'
import { menuQuery, tableQuery } from '@/features/customer-menu/api/use-menu'
import { MenuPage } from '@/features/customer-menu/components/menu-page'

/** Dine-in from a table QR code: the table is detected from the token and locked. */
export const Route = createFileRoute('/_shop/t/$tableToken')({
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(menuQuery)
    void context.queryClient.prefetchQuery(tableQuery(params.tableToken))
  },
  component: TableMenuRoute,
})

function TableMenuRoute() {
  const { tableToken } = Route.useParams()
  return (
    <>
      <MenuPage tableToken={tableToken} />
      <Outlet />
    </>
  )
}
