import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  boKeys,
  localName,
  onBoError,
  useInvalidateBackOffice,
} from '@/features/inventory/api/bo-cache'
import type { SupplierFormValues } from '@/features/suppliers/schemas/supplier.schema'
import i18n from '@/lib/i18n'
import { purchasingApi, suppliersApi } from '@/services/api'
import type { ListQuery } from '@/services/api/types'
import type {
  GrnFormValues,
  InvoiceFormValues,
  PaymentFormValues,
  PoFormValues,
  ReturnFormValues,
} from '../schemas/purchasing.schema'

export const purchasingKeys = {
  reorder: () => [...boKeys.purchasing, 'reorder'] as const,
  orders: (query: ListQuery) => [...boKeys.purchasing, 'orders', query] as const,
  order: (id: string) => [...boKeys.purchasing, 'order', id] as const,
  receipts: (query: ListQuery) => [...boKeys.purchasing, 'receipts', query] as const,
  receipt: (id: string) => [...boKeys.purchasing, 'receipt', id] as const,
  invoices: (query: ListQuery) => [...boKeys.purchasing, 'invoices', query] as const,
  payments: (query: ListQuery) => [...boKeys.purchasing, 'payments', query] as const,
  returns: (query: ListQuery) => [...boKeys.purchasing, 'returns', query] as const,
  suppliers: (query: ListQuery) => [...boKeys.suppliers, 'list', query] as const,
  supplier: (id: string) => [...boKeys.suppliers, 'detail', id] as const,
  statement: (id: string, from: string, to: string) =>
    [...boKeys.suppliers, 'statement', id, from, to] as const,
}

function useList<T>(
  key: readonly unknown[],
  fn: (signal?: AbortSignal) => Promise<T>,
  enabled = true,
) {
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fn(signal),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export const usePurchaseOrders = (q: ListQuery, enabled = true) =>
  useList(purchasingKeys.orders(q), (s) => purchasingApi.orders(q, s), enabled)
export const useReceipts = (q: ListQuery, enabled = true) =>
  useList(purchasingKeys.receipts(q), (s) => purchasingApi.receipts(q, s), enabled)
export const useInvoices = (q: ListQuery, enabled = true) =>
  useList(purchasingKeys.invoices(q), (s) => purchasingApi.invoices(q, s), enabled)
export const usePayments = (q: ListQuery, enabled = true) =>
  useList(purchasingKeys.payments(q), (s) => purchasingApi.payments(q, s), enabled)
export const useReturns = (q: ListQuery, enabled = true) =>
  useList(purchasingKeys.returns(q), (s) => purchasingApi.returns(q, s), enabled)
export const useSuppliers = (q: ListQuery, enabled = true) =>
  useList(purchasingKeys.suppliers(q), (s) => suppliersApi.list(q, s), enabled)

const all =
  <T>(fn: (q: ListQuery) => Promise<{ data: T[] }>) =>
  (query: ListQuery) =>
    fn({ ...query, page: 1, pageSize: 10_000 }).then((r) => r.data)

export const fetchAllOrders = all(purchasingApi.orders)
export const fetchAllReceipts = all(purchasingApi.receipts)
export const fetchAllInvoices = all(purchasingApi.invoices)
export const fetchAllPayments = all(purchasingApi.payments)
export const fetchAllReturns = all(purchasingApi.returns)
export const fetchAllSuppliers = all(suppliersApi.list)

export function useReorder() {
  return useQuery({ queryKey: purchasingKeys.reorder(), queryFn: purchasingApi.reorder })
}

export function usePurchaseOrder(id: string | undefined) {
  return useQuery({
    queryKey: purchasingKeys.order(id ?? ''),
    queryFn: () => purchasingApi.order(id!),
    enabled: Boolean(id),
  })
}

export function useReceipt(id: string | undefined) {
  return useQuery({
    queryKey: purchasingKeys.receipt(id ?? ''),
    queryFn: () => purchasingApi.receipt(id!),
    enabled: Boolean(id),
  })
}

export function useSupplier(id: string, enabled = true) {
  return useQuery({
    queryKey: purchasingKeys.supplier(id),
    queryFn: () => suppliersApi.get(id),
    enabled: enabled && Boolean(id),
  })
}

export function useSupplierStatement(id: string, from: string, to: string) {
  return useQuery({
    queryKey: purchasingKeys.statement(id, from, to),
    queryFn: () => suppliersApi.statement(id, from, to),
    placeholderData: keepPreviousData,
  })
}

/* ─── Mutations ─── */

function useBoMutation<V, R>(fn: (v: V) => Promise<R>, success?: (r: R, v: V) => string | null) {
  const invalidate = useInvalidateBackOffice()
  return useMutation({
    mutationFn: fn,
    onSuccess: (result, vars) => {
      const message = success?.(result, vars)
      if (message) toast.success(message)
      invalidate()
    },
    onError: onBoError,
  })
}

export const useSaveSupplier = () =>
  useBoMutation(
    ({ id, values }: { id: string | null; values: SupplierFormValues }) =>
      id ? suppliersApi.update(id, values) : suppliersApi.create(values),
    (s) => i18n.t('bo.suppliers.toast.saved', { name: localName(s) }),
  )

export const useDraftFromReorder = () =>
  useBoMutation(
    (lines: { ingredientId: string; qty: number; supplierId: string | null }[]) =>
      purchasingApi.draftFromReorder(lines),
    (orders) => i18n.t('bo.purchasing.toast.draftsCreated', { count: orders.length }),
  )

export const useSavePurchaseOrder = () =>
  useBoMutation(
    ({ id, values }: { id: string | null; values: PoFormValues }) =>
      id ? purchasingApi.updateOrder(id, values) : purchasingApi.createOrder(values),
    (po) => i18n.t('bo.purchasing.toast.saved', { number: po.number }),
  )

export const usePoAction = () =>
  useBoMutation(
    ({
      id,
      action,
      via,
    }: {
      id: string
      action: 'send' | 'approve' | 'reject' | 'resend' | 'cancel'
      via?: 'email' | 'whatsapp'
    }) => purchasingApi.orderAction(id, action, via),
    (r, v) =>
      r.order.status === 'pendingApproval' && v.action === 'send'
        ? i18n.t('bo.purchasing.toast.needsApproval', { number: r.order.number })
        : i18n.t(`bo.purchasing.toast.${v.action}`, { number: r.order.number }),
  )

export const useReceiveGoods = () =>
  useBoMutation(
    (values: GrnFormValues & { poId: string | null; supplierId?: string; storeId?: string }) =>
      purchasingApi.receive(values),
    (r) => i18n.t('bo.receipts.toast.posted', { number: r.receipt.number }),
  )

export const useCreateInvoice = () =>
  useBoMutation(
    (values: InvoiceFormValues) => purchasingApi.createInvoice(values),
    (r) => i18n.t('bo.invoices.toast.created', { number: r.number }),
  )

export const useCreatePayment = () =>
  useBoMutation(
    (values: PaymentFormValues) => purchasingApi.createPayment(values),
    (r) => i18n.t('bo.payments.toast.created', { number: r.number }),
  )

export const useCreateReturn = () =>
  useBoMutation(
    (values: ReturnFormValues) => purchasingApi.createReturn(values),
    (r) => i18n.t('bo.returns.toast.created', { number: r.number }),
  )
