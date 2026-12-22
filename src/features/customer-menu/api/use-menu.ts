import { queryOptions, useMutation, useQuery } from '@tanstack/react-query'
import { queryClient } from '@/app/query-client'
import { onBroadcast } from '@/lib/broadcast'
import { storefrontApi } from '@/services/api'
import type { MenuResponse, TableRequestType } from '../schemas/menu.schema'

export const shopKeys = {
  menu: ['shop', 'menu'] as const,
  zones: ['shop', 'zones'] as const,
  table: (token: string) => ['shop', 'table', token] as const,
}

export const menuQuery = queryOptions({
  queryKey: shopKeys.menu,
  queryFn: ({ signal }) => storefrontApi.menu(signal),
  staleTime: 20_000,
  // Items the POS marks sold out (86) disappear from open menus within half a minute
  refetchInterval: 30_000,
  refetchOnWindowFocus: true,
})

// The POS just marked an item sold out (or back): refresh open menus right away
onBroadcast((message) => {
  if (message.type === 'menuChanged')
    void queryClient.invalidateQueries({ queryKey: shopKeys.menu })
})

export function useMenu() {
  return useQuery(menuQuery)
}

/** Picks one item from the cached menu (the menu is always loaded under the item sheet). */
export function useMenuItem(itemId: string) {
  return useQuery({
    ...menuQuery,
    select: (menu: MenuResponse) => menu.items.find((i) => i.id === itemId) ?? null,
  })
}

export function useDeliveryZones() {
  return useQuery({
    queryKey: shopKeys.zones,
    queryFn: storefrontApi.deliveryZones,
    staleTime: 30 * 60_000,
  })
}

export const tableQuery = (token: string) =>
  queryOptions({
    queryKey: shopKeys.table(token),
    queryFn: ({ signal }) => storefrontApi.table(token, signal),
    staleTime: 15_000,
  })

/** The table and its running bill. Refreshes while a round is still in the kitchen. */
export function useTable(token: string | null | undefined) {
  return useQuery({
    ...tableQuery(token ?? ''),
    enabled: Boolean(token),
    refetchInterval: (query) =>
      query.state.data?.session?.rounds.some((r) => r.status !== 'served') ? 10_000 : false,
  })
}

export function useTableRequest(token: string) {
  return useMutation({
    mutationFn: (type: TableRequestType) => storefrontApi.tableRequest(token, type),
  })
}
