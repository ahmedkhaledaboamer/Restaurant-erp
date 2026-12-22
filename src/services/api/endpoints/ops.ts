/**
 * Operations API (POS, tables, waiter, KDS, shifts, orders back office).
 * The only place that knows these URLs.
 */
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import type { KdsBoard, KdsStation, KdsView } from '@/features/kds/schemas/kds.schema'
import type {
  Approval,
  ApprovalRequest,
  CustomerLookup,
  LiveServiceResult,
  LiveServiceStatus,
  StaffOptions,
  Driver,
  OpsMenu,
  OpsSettings,
  OrderListRow,
  WaiterNotification,
} from '@/features/orders/schemas/ops.schema'
import type {
  CreateOrderRequest,
  Discount,
  KitchenStatus,
  NewItem,
  Order,
  OrderEventsPage,
  OrderItem,
  PayRequest,
  RefundRequest,
  VoidItemRequest,
} from '@/features/orders/schemas/order.schema'
import type {
  CashMovementRequest,
  CloseShiftRequest,
  OpenShiftRequest,
  Shift,
  ShiftReport,
} from '@/features/shifts/schemas/shift.schema'
import type {
  FloorLayout,
  FloorView,
  MergeTablesRequest,
  MoveOrderRequest,
  SplitTableRequest,
} from '@/features/tables/schemas/table.schema'
import { http } from '../client'
import { serializeListQuery, toSearchParams } from '../query-string'
import type { ListQuery, Paginated } from '../types'

export interface ShiftWithSummary extends Shift {
  summary: { ordersCount: number; collected: number; expectedCash: number }
}

const id = encodeURIComponent
const branch = (branchId: string | null | undefined) => toSearchParams({ branchId })

export const opsApi = {
  /* Live stream */
  events: (after: number, branchId: string | null, signal?: AbortSignal) =>
    http.get<OrderEventsPage>('/ops/events', {
      params: toSearchParams({ after, branchId }),
      signal,
    }),

  /* Menu & lookups */
  settings: (signal?: AbortSignal) => http.get<OpsSettings>('/ops/settings', { signal }),
  /** Approval limits (settings.edit, audited) */
  updateSettings: (values: OpsSettings) => http.put<OpsSettings>('/ops/settings', values),
  menu: (signal?: AbortSignal) => http.get<OpsMenu>('/ops/menu', { signal }),
  setAvailability: (itemId: string, isAvailable: boolean) =>
    http.post<MenuItem>(`/ops/menu/items/${id(itemId)}/availability`, { isAvailable }),
  drivers: (branchId: string | null, signal?: AbortSignal) =>
    http.get<Driver[]>('/ops/drivers', { params: branch(branchId), signal }),
  staff: (signal?: AbortSignal) => http.get<StaffOptions>('/ops/staff', { signal }),
  /** Mock API only: the demo action that starts a live service now, whatever the hours */
  liveServiceStatus: (signal?: AbortSignal) =>
    http.get<LiveServiceStatus>('/mock/live-service', { signal }),
  startLiveService: () => http.post<LiveServiceResult>('/mock/live-service'),
  lookupCustomer: (phone: string, signal?: AbortSignal) =>
    http.get<CustomerLookup>('/ops/customers/lookup', {
      params: toSearchParams({ phone }),
      signal,
    }),
  approve: (payload: ApprovalRequest) => http.post<Approval>('/ops/approvals', payload),

  /* Orders */
  orders: (query: ListQuery, signal?: AbortSignal) =>
    http.get<Paginated<OrderListRow>>('/ops/orders', {
      params: serializeListQuery(query),
      signal,
    }),
  activeOrders: (branchId: string | null, signal?: AbortSignal) =>
    http.get<OrderListRow[]>('/ops/orders/active', { params: branch(branchId), signal }),
  deliveryOrders: (branchId: string | null, signal?: AbortSignal) =>
    http.get<OrderListRow[]>('/ops/delivery', { params: branch(branchId), signal }),
  order: (orderId: string, signal?: AbortSignal) =>
    http.get<OrderListRow>(`/ops/orders/${id(orderId)}`, { signal }),
  createOrder: (payload: CreateOrderRequest) => http.post<OrderListRow>('/ops/orders', payload),
  updateOrder: (
    orderId: string,
    patch: Partial<Pick<Order, 'guests' | 'notes' | 'customer' | 'address' | 'aggregatorRef'>>,
  ) => http.patch<OrderListRow>(`/ops/orders/${id(orderId)}`, patch),
  addItems: (
    orderId: string,
    payload: { batchId: string; items: NewItem[]; send: boolean; approvalId?: string | null },
  ) => http.post<OrderListRow>(`/ops/orders/${id(orderId)}/items`, payload),
  send: (orderId: string) => http.post<OrderListRow>(`/ops/orders/${id(orderId)}/send`),
  hold: (orderId: string) => http.post<OrderListRow>(`/ops/orders/${id(orderId)}/hold`),
  resume: (orderId: string) => http.post<OrderListRow>(`/ops/orders/${id(orderId)}/resume`),
  discount: (orderId: string, discount: Discount | null, approvalId: string | null) =>
    http.post<OrderListRow>(`/ops/orders/${id(orderId)}/discount`, { discount, approvalId }),
  itemDiscount: (
    orderId: string,
    itemId: string,
    discount: Discount | null,
    approvalId: string | null,
  ) =>
    http.post<OrderListRow>(`/ops/orders/${id(orderId)}/items/${id(itemId)}/discount`, {
      discount,
      approvalId,
    }),
  updateItem: (
    orderId: string,
    itemId: string,
    patch: Partial<Pick<OrderItem, 'quantity' | 'note' | 'allergy' | 'seat' | 'course'>>,
  ) => http.patch<OrderListRow>(`/ops/orders/${id(orderId)}/items/${id(itemId)}`, patch),
  removeItem: (orderId: string, itemId: string) =>
    http.delete<OrderListRow>(`/ops/orders/${id(orderId)}/items/${id(itemId)}`),
  voidItem: (orderId: string, itemId: string, payload: VoidItemRequest) =>
    http.post<OrderListRow>(`/ops/orders/${id(orderId)}/items/${id(itemId)}/void`, payload),
  itemStatus: (orderId: string, itemId: string, status: KitchenStatus) =>
    http.post<OrderListRow>(`/ops/orders/${id(orderId)}/items/${id(itemId)}/status`, { status }),
  cancel: (orderId: string, reason: string, approvalId: string | null) =>
    http.post<OrderListRow>(`/ops/orders/${id(orderId)}/cancel`, { reason, approvalId }),
  pay: (orderId: string, payload: PayRequest) =>
    http.post<OrderListRow>(`/ops/orders/${id(orderId)}/payments`, payload),
  refund: (orderId: string, payload: RefundRequest) =>
    http.post<OrderListRow>(`/ops/orders/${id(orderId)}/refunds`, payload),
  assignDriver: (orderId: string, driverId: string | null) =>
    http.post<OrderListRow>(`/ops/orders/${id(orderId)}/driver`, { driverId }),
  deliveryStage: (
    orderId: string,
    stage: 'new' | 'preparing' | 'ready' | 'out' | 'delivered',
    driverId?: string | null,
  ) => http.post<OrderListRow>(`/ops/orders/${id(orderId)}/delivery`, { stage, driverId }),

  /* Floor & tables */
  floor: (branchId: string | null, signal?: AbortSignal) =>
    http.get<FloorView>('/ops/floor', { params: branch(branchId), signal }),
  saveFloor: (layout: FloorLayout) => http.put<FloorView>('/ops/floor', layout),
  cleanTable: (tableId: string) => http.post<FloorView>(`/ops/tables/${id(tableId)}/clean`),
  requestBill: (tableId: string) => http.post<FloorView>(`/ops/tables/${id(tableId)}/bill-request`),
  moveOrder: (orderId: string, payload: MoveOrderRequest) =>
    http.post<FloorView>(`/ops/orders/${id(orderId)}/move`, payload),
  mergeTables: (tableId: string, payload: MergeTablesRequest) =>
    http.post<FloorView>(`/ops/tables/${id(tableId)}/merge`, payload),
  splitTable: (tableId: string, payload: SplitTableRequest) =>
    http.post<FloorView>(`/ops/tables/${id(tableId)}/split`, payload),

  /* Waiter */
  inbox: (branchId: string | null, signal?: AbortSignal) =>
    http.get<WaiterNotification[]>('/ops/waiter/inbox', { params: branch(branchId), signal }),
  doneCall: (callId: string) =>
    http.post<WaiterNotification[]>(`/ops/waiter/calls/${id(callId)}/done`),
  servedReady: (orderId: string, round: number) =>
    http.post<WaiterNotification[]>(`/ops/waiter/ready/${id(orderId)}/${round}/served`),

  /* KDS */
  kds: (branchId: string | null, station: KdsStation, view: KdsView, signal?: AbortSignal) =>
    http.get<KdsBoard>('/ops/kds/tickets', {
      params: toSearchParams({ branchId, station, view }),
      signal,
    }),
  bump: (ticketId: string, station: KdsStation) =>
    http.post<void>(`/ops/kds/tickets/${id(ticketId)}/bump`, { station }),
  recall: (ticketId: string, station: KdsStation) =>
    http.post<void>(`/ops/kds/tickets/${id(ticketId)}/recall`, { station }),
  serveTicket: (ticketId: string) => http.post<void>(`/ops/kds/tickets/${id(ticketId)}/serve`),

  /* Shifts */
  currentShift: (signal?: AbortSignal) =>
    http.get<ShiftWithSummary | null>('/ops/shifts/current', { signal }),
  shifts: (branchId: string | null, signal?: AbortSignal) =>
    http.get<ShiftWithSummary[]>('/ops/shifts', { params: branch(branchId), signal }),
  openShift: (payload: OpenShiftRequest & { branchId: string | null }) =>
    http.post<ShiftWithSummary>('/ops/shifts/open', payload),
  shiftReport: (shiftId: string, signal?: AbortSignal) =>
    http.get<ShiftReport>(`/ops/shifts/${id(shiftId)}/report`, { signal }),
  cashMovement: (shiftId: string, payload: CashMovementRequest) =>
    http.post<ShiftWithSummary>(`/ops/shifts/${id(shiftId)}/movements`, payload),
  closeShift: (shiftId: string, payload: CloseShiftRequest) =>
    http.post<ShiftReport>(`/ops/shifts/${id(shiftId)}/close`, payload),
}
