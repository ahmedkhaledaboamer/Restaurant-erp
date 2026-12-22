import type {
  DeliveryZone,
  MenuItem,
  MenuResponse,
  OrderType,
  Promo,
  PublicTable,
  TableRequestResult,
  TableRequestType,
} from '@/features/customer-menu/schemas/menu.schema'
import type {
  CustomerOrder,
  PlaceOrderRequest,
  RatingPayload,
} from '@/features/order-tracking/schemas/order.schema'
import { http } from '../client'

/** Public storefront: menu, promos, tables and orders. Works for guests and signed-in customers. */
export const storefrontApi = {
  menu: (signal?: AbortSignal) => http.get<MenuResponse>('/public/menu', { signal }),
  item: (id: string, signal?: AbortSignal) =>
    http.get<MenuItem>(`/public/menu/items/${encodeURIComponent(id)}`, { signal }),
  deliveryZones: () => http.get<DeliveryZone[]>('/public/delivery-zones'),
  validatePromo: (code: string, orderType: OrderType) =>
    http.post<Promo>('/public/promos/validate', { code, orderType }),

  table: (token: string, signal?: AbortSignal) =>
    http.get<PublicTable>(`/public/tables/${encodeURIComponent(token)}`, { signal }),
  tableRequest: (token: string, type: TableRequestType) =>
    http.post<TableRequestResult>(`/public/tables/${encodeURIComponent(token)}/requests`, { type }),
}

export const ordersApi = {
  place: (payload: PlaceOrderRequest) => http.post<CustomerOrder>('/public/orders', payload),
  get: (id: string, signal?: AbortSignal) =>
    http.get<CustomerOrder>(`/public/orders/${encodeURIComponent(id)}`, { signal }),
  rate: (id: string, payload: RatingPayload) =>
    http.post<CustomerOrder>(`/public/orders/${encodeURIComponent(id)}/rating`, payload),
}
