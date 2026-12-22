import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import i18n from '@/lib/i18n'
import { inventoryApi, stockCountApi, wasteApi } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type { CountFormValues } from '@/features/stock-count/schemas/count.schema'
import type { WasteFormValues } from '@/features/waste/schemas/waste.schema'
import type {
  AdjustmentFormValues,
  IngredientFormValues,
  TransferFormValues,
} from '../schemas/inventory.schema'
import { boKeys, onBoError, useInvalidateBackOffice } from './bo-cache'

export const inventoryKeys = {
  stock: (query: ListQuery, store?: string) =>
    [...boKeys.inventory, 'stock', query, store] as const,
  summary: (store?: string) => [...boKeys.inventory, 'summary', store] as const,
  lookups: () => [...boKeys.inventory, 'lookups'] as const,
  ingredient: (id: string) => [...boKeys.inventory, 'ingredient', id] as const,
  movements: (id: string, query: ListQuery) =>
    [...boKeys.inventory, 'movements', id, query] as const,
  transfers: (query: ListQuery) => [...boKeys.inventory, 'transfers', query] as const,
  usage: (from?: string, to?: string) => [...boKeys.inventory, 'usage', from, to] as const,
  alerts: () => [...boKeys.inventory, 'alerts'] as const,
  counts: (query: ListQuery) => [...boKeys.counts, 'list', query] as const,
  count: (id: string) => [...boKeys.counts, 'detail', id] as const,
  waste: (query: ListQuery) => [...boKeys.waste, 'list', query] as const,
  wasteReport: (from: string, to: string) => [...boKeys.waste, 'report', from, to] as const,
}

/* ─── Queries ─── */

export function useInventoryLookups(enabled = true) {
  return useQuery({
    queryKey: inventoryKeys.lookups(),
    queryFn: inventoryApi.lookups,
    staleTime: 60_000,
    enabled,
  })
}

export function useStock(query: ListQuery, store?: string) {
  return useQuery({
    queryKey: inventoryKeys.stock(query, store),
    queryFn: ({ signal }) => inventoryApi.stock(query, store, signal),
    placeholderData: keepPreviousData,
  })
}

export const fetchAllStock = (query: ListQuery, store?: string) =>
  inventoryApi.stock({ ...query, page: 1, pageSize: 10_000 }, store).then((r) => r.data)

/** On-hand per ingredient in one store (stock units), for line editors. */
export function useStoreStock(storeId: string | null | undefined) {
  return useQuery({
    queryKey: [...boKeys.inventory, 'store-stock', storeId] as const,
    queryFn: async () => {
      const rows = await fetchAllStock({ page: 1, pageSize: 10_000 }, storeId!)
      return new Map(rows.map((r) => [r.id, r.onHand]))
    },
    enabled: Boolean(storeId),
    staleTime: 15_000,
  })
}

export function useStockSummary(store?: string) {
  return useQuery({
    queryKey: inventoryKeys.summary(store),
    queryFn: () => inventoryApi.summary(store),
  })
}

export function useIngredient(id: string, enabled = true) {
  return useQuery({
    queryKey: inventoryKeys.ingredient(id),
    queryFn: () => inventoryApi.ingredient(id),
    enabled: enabled && Boolean(id),
  })
}

export function useMovements(id: string, query: ListQuery) {
  return useQuery({
    queryKey: inventoryKeys.movements(id, query),
    queryFn: ({ signal }) => inventoryApi.movements(id, query, signal),
    placeholderData: keepPreviousData,
  })
}

export function useTransfers(query: ListQuery) {
  return useQuery({
    queryKey: inventoryKeys.transfers(query),
    queryFn: ({ signal }) => inventoryApi.transfers(query, signal),
    placeholderData: keepPreviousData,
  })
}

export function useUsageReport(from?: string, to?: string) {
  return useQuery({
    queryKey: inventoryKeys.usage(from, to),
    queryFn: () => inventoryApi.usage(from, to),
    placeholderData: keepPreviousData,
  })
}

export function useStockAlerts(enabled = true) {
  return useQuery({ queryKey: inventoryKeys.alerts(), queryFn: inventoryApi.alerts, enabled })
}

export function useStockCounts(query: ListQuery) {
  return useQuery({
    queryKey: inventoryKeys.counts(query),
    queryFn: ({ signal }) => stockCountApi.list(query, signal),
    placeholderData: keepPreviousData,
  })
}

export function useStockCount(id: string) {
  return useQuery({ queryKey: inventoryKeys.count(id), queryFn: () => stockCountApi.get(id) })
}

export function useWaste(query: ListQuery) {
  return useQuery({
    queryKey: inventoryKeys.waste(query),
    queryFn: ({ signal }) => wasteApi.list(query, signal),
    placeholderData: keepPreviousData,
  })
}

export const fetchAllWaste = (query: ListQuery) =>
  wasteApi.list({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export function useWasteReport(from: string, to: string) {
  return useQuery({
    queryKey: inventoryKeys.wasteReport(from, to),
    queryFn: () => wasteApi.report(from, to),
    placeholderData: keepPreviousData,
  })
}

/* ─── Mutations ─── */

function useBoMutation<V, R>(
  fn: (v: V) => Promise<R>,
  success?: (r: R, v: V) => string | null,
  opts: { menu?: boolean } = {},
) {
  const invalidate = useInvalidateBackOffice()
  return useMutation({
    mutationFn: fn,
    onSuccess: (result, vars) => {
      const message = success?.(result, vars)
      if (message) toast.success(message)
      invalidate(opts)
    },
    onError: onBoError,
  })
}

export const useSaveIngredient = () =>
  useBoMutation(
    ({ id, values }: { id: string | null; values: IngredientFormValues }) =>
      id ? inventoryApi.updateIngredient(id, values) : inventoryApi.createIngredient(values),
    () => i18n.t('bo.inventory.toast.ingredientSaved'),
  )

export const useAdjustStock = () =>
  useBoMutation(
    (values: AdjustmentFormValues) => inventoryApi.adjust(values),
    (r) => i18n.t('bo.inventory.toast.adjusted', { number: r.number }),
  )

export const useCreateTransfer = () =>
  useBoMutation(
    (values: TransferFormValues & { send: boolean }) => inventoryApi.createTransfer(values),
    (r) => i18n.t('bo.transfers.toast.created', { number: r.number }),
  )

export const useTransferAction = () =>
  useBoMutation(
    ({
      id,
      action,
      lines,
    }: {
      id: string
      action: 'send' | 'receive' | 'cancel'
      lines?: { ingredientId: string; receivedQty: number }[]
    }) => inventoryApi.transferAction(id, action, lines ? { lines } : undefined),
    (r, v) => i18n.t(`bo.transfers.toast.${v.action}`, { number: r.number }),
  )

export const useMarkAlertsRead = () =>
  useBoMutation((ids: string[] | undefined) => inventoryApi.markAlertsRead(ids))

export const useCreateCount = () =>
  useBoMutation(
    (values: CountFormValues) => stockCountApi.create(values),
    (r) => i18n.t('bo.counts.toast.created', { number: r.number }),
  )

export const useSaveCountLines = () => {
  const invalidate = useInvalidateBackOffice()
  return useMutation({
    mutationFn: ({
      id,
      lines,
    }: {
      id: string
      lines: { ingredientId: string; storeId: string; countedQty: number | null }[]
    }) => stockCountApi.saveLines(id, lines),
    onSuccess: () => invalidate(),
    onError: onBoError,
  })
}

export const useCountAction = () =>
  useBoMutation(
    ({ id, action }: { id: string; action: 'submit' | 'approve' | 'reopen' | 'cancel' }) =>
      stockCountApi.action(id, action),
    (r, v) => i18n.t(`bo.counts.toast.${v.action}`, { number: r.number }),
  )

export const useLogWaste = () =>
  useBoMutation(
    (values: WasteFormValues) => wasteApi.create(values),
    (r) => i18n.t('bo.waste.toast.logged', { cost: r.cost.toFixed(2) }),
  )
