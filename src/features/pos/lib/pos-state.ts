/**
 * The cashier's working ticket: lines not saved yet, plus the order they belong to (if any).
 * Saved lines live on the server order; only new, unsent lines live here.
 */
import { lineKey, type Selections } from '@/features/cart/lib/pricing'
import type {
  Discount,
  NewItem,
  Order,
  OrderAddress,
  OrderSource,
  PosOrderType,
} from '@/features/orders/schemas/order.schema'

export interface DraftLine {
  key: string
  itemId: string
  sizeId: string | null
  modifiers: Selections
  quantity: number
  note: string
  allergy: boolean
  seat: number | null
  course: number | null
  discount: Discount | null
}

export interface OrderSetup {
  type: PosOrderType
  source: OrderSource
  tableId: string | null
  tableNumber: number | null
  guests: number
  customer: { id: string | null; name: string; phone: string } | null
  address: OrderAddress | null
  driverId: string | null
  aggregatorRef: string
  notes: string
}

export interface PosState {
  /** The saved order this ticket adds to (null = a brand-new order) */
  orderId: string | null
  setup: OrderSetup
  lines: DraftLine[]
  /** Order discount on a new order (saved orders change it on the server) */
  discount: Discount | null
  /** New lines go to this seat / course */
  seat: number | null
  course: number | null
  /** Draft line key or saved item id the keyboard +/− act on */
  selected: string | null
}

export const emptySetup = (
  type: PosOrderType = 'takeaway',
  source: OrderSource = 'pos',
): OrderSetup => ({
  type,
  source,
  tableId: null,
  tableNumber: null,
  guests: 1,
  customer: null,
  address: null,
  driverId: null,
  aggregatorRef: '',
  notes: '',
})

export const initialPosState = (
  type: PosOrderType = 'takeaway',
  source: OrderSource = 'pos',
): PosState => ({
  orderId: null,
  setup: emptySetup(type, source),
  lines: [],
  discount: null,
  seat: null,
  course: null,
  selected: null,
})

export const setupFromOrder = (order: Order): OrderSetup => ({
  type: order.type,
  source: order.source,
  tableId: order.tableId,
  tableNumber: order.tableNumber,
  guests: order.guests,
  customer: order.customer,
  address: order.address,
  driverId: order.delivery?.driverId ?? null,
  aggregatorRef: order.aggregatorRef ?? '',
  notes: order.notes,
})

export type PosAction =
  | { type: 'reset'; orderType?: PosOrderType; source?: OrderSource }
  | { type: 'attach'; order: Order; keepLines?: boolean }
  /** Open a saved order by id; its details follow once it loads */
  | { type: 'open'; orderId: string }
  | { type: 'setup'; patch: Partial<OrderSetup> }
  | { type: 'add'; line: Omit<DraftLine, 'key' | 'seat' | 'course'> & { key?: string } }
  | { type: 'update'; key: string; patch: Partial<DraftLine> }
  | { type: 'remove'; key: string }
  | { type: 'clearLines' }
  | { type: 'discount'; discount: Discount | null }
  | { type: 'seat'; seat: number | null }
  | { type: 'course'; course: number | null }
  | { type: 'select'; key: string | null }

let seq = 0
export const newKey = (prefix = 'l') =>
  `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`

export function posReducer(state: PosState, action: PosAction): PosState {
  switch (action.type) {
    case 'reset':
      return initialPosState(
        action.orderType ?? state.setup.type,
        action.source ?? state.setup.source,
      )
    case 'attach':
      return {
        ...state,
        orderId: action.order.id,
        setup: setupFromOrder(action.order),
        lines: action.keepLines ? state.lines : [],
        discount: null,
        selected: null,
      }
    case 'open':
      return { ...state, orderId: action.orderId, lines: [], discount: null, selected: null }
    case 'setup':
      return { ...state, setup: { ...state.setup, ...action.patch } }
    case 'add': {
      const line: DraftLine = {
        ...action.line,
        key: action.line.key ?? newKey(),
        seat: state.seat,
        course: state.course,
      }
      // Same item, choices, note, seat and course → one line with a bigger quantity
      const same = state.lines.find(
        (l) =>
          lineKey(l) === lineKey(line) &&
          l.seat === line.seat &&
          l.course === line.course &&
          l.allergy === line.allergy &&
          !l.discount,
      )
      if (same)
        return {
          ...state,
          lines: state.lines.map((l) =>
            l.key === same.key ? { ...l, quantity: Math.min(99, l.quantity + line.quantity) } : l,
          ),
          selected: same.key,
        }
      return { ...state, lines: [...state.lines, line], selected: line.key }
    }
    case 'update':
      return {
        ...state,
        lines: state.lines.map((l) => (l.key === action.key ? { ...l, ...action.patch } : l)),
      }
    case 'remove':
      return {
        ...state,
        lines: state.lines.filter((l) => l.key !== action.key),
        selected: state.selected === action.key ? null : state.selected,
      }
    case 'clearLines':
      return { ...state, lines: [], selected: null }
    case 'discount':
      return { ...state, discount: action.discount }
    case 'seat':
      return { ...state, seat: action.seat }
    case 'course':
      return { ...state, course: action.course }
    case 'select':
      return { ...state, selected: action.key }
  }
}

export const toNewItem = (line: DraftLine): NewItem => ({
  itemId: line.itemId,
  sizeId: line.sizeId,
  modifiers: line.modifiers,
  quantity: line.quantity,
  note: line.note,
  allergy: line.allergy,
  seat: line.seat,
  course: line.course,
  discount: line.discount,
})
