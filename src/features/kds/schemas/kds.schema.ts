import type {
  Fulfilment,
  KitchenStatus,
  OrderSource,
  PosOrderType,
  Station,
} from '@/features/orders/schemas/order.schema'

export const KDS_STATIONS = ['all', 'grill', 'cold', 'drinks', 'desserts'] as const
export type KdsStation = (typeof KDS_STATIONS)[number]

export const KDS_VIEWS = ['kitchen', 'expo', 'recall'] as const
export type KdsView = (typeof KDS_VIEWS)[number]

export interface KdsTicketItem {
  id: string
  nameEn: string
  nameAr: string
  sizeNameEn: string | null
  sizeNameAr: string | null
  modifiers: { nameEn: string; nameAr: string }[]
  quantity: number
  note: string
  allergy: boolean
  station: Station
  status: KitchenStatus
  prepMinutes: number
  seat: number | null
  course: number | null
  /** Voided after the ticket was sent — shown struck through */
  voidedAt: string | null
  voidReason: string | null
}

export type StationProgress = 'pending' | 'preparing' | 'ready' | 'served'

/** One kitchen order ticket (KOT): the items of an order sent together. */
export interface KdsTicket {
  id: string
  orderId: string
  orderNumber: string
  round: number
  /** Round > 1: items added to an order already in the kitchen */
  isAddition: boolean
  type: PosOrderType
  fulfilment: Fulfilment
  source: OrderSource
  tableNumber: number | null
  guests: number
  waiterName: string | null
  customerName: string | null
  notes: string
  sentAt: string
  items: KdsTicketItem[]
  /** Progress per station that has items on this ticket */
  stations: Partial<Record<Station, StationProgress>>
  /** Longest prep time on the ticket (minutes) — drives the timer colours */
  prepMinutes: number
  bumpedAt: string | null
  servedAt: string | null
}

export interface KdsBoard {
  tickets: KdsTicket[]
  serverTime: string
}

export interface KdsPrefs {
  station: KdsStation
  view: KdsView
  /** Amber once a ticket runs over this share of its prep time (1 = 100 %) */
  warnRatio: number
  /** Red after this many minutes over the prep time */
  lateMinutes: number
  sound: boolean
  theme: 'dark' | 'light'
  columns: 'auto' | 3 | 4 | 5
}

export const DEFAULT_KDS_PREFS: KdsPrefs = {
  station: 'all',
  view: 'kitchen',
  warnRatio: 1,
  lateMinutes: 5,
  sound: true,
  theme: 'dark',
  columns: 'auto',
}

export type TimerTone = 'ok' | 'warn' | 'late'

/** Green until the prep time, amber when over it, red when very late. */
export function timerTone(
  elapsedMinutes: number,
  prepMinutes: number,
  prefs: Pick<KdsPrefs, 'warnRatio' | 'lateMinutes'>,
): TimerTone {
  const warnAt = prepMinutes * prefs.warnRatio
  if (elapsedMinutes >= warnAt + prefs.lateMinutes) return 'late'
  if (elapsedMinutes >= warnAt) return 'warn'
  return 'ok'
}
