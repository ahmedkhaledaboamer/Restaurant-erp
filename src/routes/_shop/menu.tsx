import { createFileRoute, Outlet } from '@tanstack/react-router'
import { menuQuery } from '@/features/customer-menu/api/use-menu'
import { MenuPage } from '@/features/customer-menu/components/menu-page'

/** Online menu (pickup & delivery). Item details open on top as a child route. */
export const Route = createFileRoute('/_shop/menu')({
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(menuQuery)
  },
  component: OnlineMenuRoute,
})

function OnlineMenuRoute() {
  return (
    <>
      <MenuPage />
      <Outlet />
    </>
  )
}
