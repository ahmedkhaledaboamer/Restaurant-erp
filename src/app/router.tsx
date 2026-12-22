import type { QueryClient } from '@tanstack/react-query'
import { createRouter } from '@tanstack/react-router'
import { NotFoundPage, RouteErrorPage, RoutePending } from '@/components/layout/route-states'
import { routeTree } from '@/routeTree.gen'
import { queryClient } from './query-client'
import { type AppStore, store } from './store'

export interface RouterContext {
  queryClient: QueryClient
  store: AppStore
}

export const router = createRouter({
  routeTree,
  context: { queryClient, store },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  defaultPendingComponent: RoutePending,
  defaultErrorComponent: RouteErrorPage,
  defaultNotFoundComponent: NotFoundPage,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
