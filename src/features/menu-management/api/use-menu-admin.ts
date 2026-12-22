import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  boKeys,
  localName,
  onBoError,
  useInvalidateBackOffice,
} from '@/features/inventory/api/bo-cache'
import i18n from '@/lib/i18n'
import { type ItemPayload, menuAdminApi, type RecipePayload } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type {
  BulkItemAction,
  CategoryFormValues,
  DealFormValues,
  ModifierGroupFormValues,
  PriceUpdateValues,
} from '../schemas/menu-admin.schema'

export const menuAdminKeys = {
  items: (query: ListQuery) => [...boKeys.menu, 'items', query] as const,
  item: (id: string) => [...boKeys.menu, 'item', id] as const,
  history: (id: string) => [...boKeys.menu, 'history', id] as const,
  categories: () => [...boKeys.menu, 'categories'] as const,
  groups: () => [...boKeys.menu, 'groups'] as const,
  deals: () => [...boKeys.menu, 'deals'] as const,
}

export function useAdminItems(query: ListQuery) {
  return useQuery({
    queryKey: menuAdminKeys.items(query),
    queryFn: ({ signal }) => menuAdminApi.items(query, signal),
    placeholderData: keepPreviousData,
  })
}

export const fetchAllAdminItems = (query: ListQuery) =>
  menuAdminApi.items({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export function useAdminItem(id: string | undefined) {
  return useQuery({
    queryKey: menuAdminKeys.item(id ?? ''),
    queryFn: () => menuAdminApi.item(id!),
    enabled: Boolean(id),
  })
}

export function useItemHistory(id: string | undefined) {
  return useQuery({
    queryKey: menuAdminKeys.history(id ?? ''),
    queryFn: () => menuAdminApi.history(id!),
    enabled: Boolean(id),
  })
}

export function useAdminCategories() {
  return useQuery({ queryKey: menuAdminKeys.categories(), queryFn: menuAdminApi.categories })
}

export function useModifierGroups() {
  return useQuery({ queryKey: menuAdminKeys.groups(), queryFn: menuAdminApi.modifierGroups })
}

export function useDeals() {
  return useQuery({ queryKey: menuAdminKeys.deals(), queryFn: menuAdminApi.deals })
}

/* ─── Mutations (every one refreshes the storefront and POS menus too) ─── */

function useMenuMutation<V, R>(fn: (v: V) => Promise<R>, success?: (r: R, v: V) => string | null) {
  const invalidate = useInvalidateBackOffice()
  return useMutation({
    mutationFn: fn,
    onSuccess: (result, vars) => {
      const message = success?.(result, vars)
      if (message) toast.success(message)
      invalidate({ menu: true })
    },
    onError: onBoError,
  })
}

export const useSaveItem = () =>
  useMenuMutation(
    ({ id, payload }: { id: string | null; payload: ItemPayload }) =>
      id ? menuAdminApi.updateItem(id, payload) : menuAdminApi.createItem(payload),
    (item, { id }) =>
      i18n.t(id ? 'bo.menu.toast.itemSaved' : 'bo.menu.toast.itemCreated', {
        name: localName(item),
      }),
  )

export const useDeleteItem = () =>
  useMenuMutation(menuAdminApi.deleteItem, () => i18n.t('bo.menu.toast.itemDeleted'))

export const useBulkItems = () =>
  useMenuMutation(
    ({ ids, action }: { ids: string[]; action: BulkItemAction }) => menuAdminApi.bulk(ids, action),
    (r) => i18n.t('bo.menu.toast.bulkDone', { count: r.updated }),
  )

export function usePricePreview() {
  return useMutation({
    mutationFn: ({ ids, update }: { ids: string[]; update: PriceUpdateValues }) =>
      menuAdminApi.pricePreview(ids, update),
    onError: onBoError,
  })
}

export const useSaveRecipes = () =>
  useMenuMutation(
    ({ id, recipes }: { id: string; recipes: RecipePayload[] }) =>
      menuAdminApi.saveRecipes(id, recipes),
    () => i18n.t('bo.recipes.toast.saved'),
  )

export const useSaveCategory = () =>
  useMenuMutation(
    ({ id, values }: { id: string | null; values: CategoryFormValues }) =>
      id ? menuAdminApi.updateCategory(id, values) : menuAdminApi.createCategory(values),
    () => i18n.t('bo.menu.toast.categorySaved'),
  )

export const useDeleteCategory = () =>
  useMenuMutation(menuAdminApi.deleteCategory, () => i18n.t('bo.menu.toast.categoryDeleted'))

export const useReorderCategories = () => useMenuMutation(menuAdminApi.reorderCategories)

export const useSaveModifierGroup = () =>
  useMenuMutation(
    ({ id, values }: { id: string | null; values: ModifierGroupFormValues }) =>
      id ? menuAdminApi.updateModifierGroup(id, values) : menuAdminApi.createModifierGroup(values),
    () => i18n.t('bo.menu.toast.groupSaved'),
  )

export const useDeleteModifierGroup = () =>
  useMenuMutation(menuAdminApi.deleteModifierGroup, () => i18n.t('bo.menu.toast.groupDeleted'))

export const useSaveDeal = () =>
  useMenuMutation(
    ({ id, values }: { id: string | null; values: DealFormValues }) =>
      id ? menuAdminApi.updateDeal(id, values) : menuAdminApi.createDeal(values),
    () => i18n.t('bo.menu.toast.dealSaved'),
  )

export const useDeleteDeal = () =>
  useMenuMutation(menuAdminApi.deleteDeal, () => i18n.t('bo.menu.toast.dealDeleted'))
