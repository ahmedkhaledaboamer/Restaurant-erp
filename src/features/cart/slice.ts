import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { OrderType, Promo } from '@/features/customer-menu/schemas/menu.schema'
import { storage } from '@/lib/storage'
import { lineKey, normalizeSelections, type Selections } from './lib/pricing'

/**
 * The storefront cart.
 *
 * Every dine-in table has its own cart (`table:<token>`), so scanning a second QR code never
 * mixes orders. Pickup and delivery share one "online" cart: switching between them keeps the
 * items and only re-prices them (delivery has its own prices).
 */

export interface CartLine {
  /** Same item + size + choices + note → same key → one line with a bigger quantity */
  key: string
  itemId: string
  sizeId: string | null
  modifiers: Selections
  quantity: number
  note: string
}

export interface Cart {
  lines: CartLine[]
  /** Kept as returned by the server so the discount can be re-evaluated live as the cart changes */
  promo: Promo | null
  kitchenNote: string
  updatedAt: number
}

export interface TableContext {
  token: string
  number: number
  branchId: string
}

export interface OrderContext {
  orderType: OrderType
  /** The table this device last scanned (kept while ordering pickup, to switch back) */
  table: TableContext | null
  /** Pickup branch */
  branchId: string | null
  /** ISO time for a scheduled pickup/delivery; null = as soon as possible */
  scheduledFor: string | null
  /** Delivery zone chosen in checkout (drives the fee shown in the cart) */
  zoneId: string | null
}

export interface CartState {
  context: OrderContext
  carts: Record<string, Cart>
}

export const CART_STORAGE_KEY = 'cart'
export const MAX_QUANTITY = 99
/** Table carts older than this are dropped on load: the guests have left. */
const TABLE_CART_TTL = 12 * 60 * 60_000

const emptyCart = (): Cart => ({ lines: [], promo: null, kitchenNote: '', updatedAt: Date.now() })

const defaults: CartState = {
  context: { orderType: 'delivery', table: null, branchId: null, scheduledFor: null, zoneId: null },
  carts: {},
}

export const cartKeyFor = (context: OrderContext) =>
  context.orderType === 'dineIn' && context.table ? `table:${context.table.token}` : 'online'

function loadInitial(): CartState {
  const saved = storage.get<Partial<CartState>>(CART_STORAGE_KEY, {})
  const carts = Object.fromEntries(
    Object.entries(saved.carts ?? {}).filter(
      ([key, cart]) => !key.startsWith('table:') || Date.now() - cart.updatedAt < TABLE_CART_TTL,
    ),
  )
  const context = { ...defaults.context, ...saved.context }
  if (context.orderType === 'dineIn' && !context.table) context.orderType = 'delivery'
  // A scheduled time in the past is meaningless after a reload
  if (context.scheduledFor && new Date(context.scheduledFor).getTime() < Date.now())
    context.scheduledFor = null
  return { context, carts }
}

export interface AddLinePayload {
  itemId: string
  sizeId: string | null
  modifiers: Selections
  quantity: number
  note: string
}

const clampQuantity = (q: number) => Math.max(1, Math.min(MAX_QUANTITY, Math.floor(q)))

function toLine(payload: AddLinePayload): CartLine {
  const modifiers = normalizeSelections(payload.modifiers)
  const note = payload.note.trim().slice(0, 140)
  return {
    key: lineKey({ itemId: payload.itemId, sizeId: payload.sizeId, modifiers, note }),
    itemId: payload.itemId,
    sizeId: payload.sizeId,
    modifiers,
    quantity: clampQuantity(payload.quantity),
    note,
  }
}

const cartSlice = createSlice({
  name: 'cart',
  initialState: loadInitial,
  reducers: {
    /** Dine-in from a QR code: locks the order type to this table. */
    tableScanned(state, action: PayloadAction<TableContext>) {
      state.context.table = action.payload
      state.context.orderType = 'dineIn'
      state.context.scheduledFor = null
    },
    orderTypeChanged(state, action: PayloadAction<OrderType>) {
      if (action.payload === 'dineIn' && !state.context.table) return
      state.context.orderType = action.payload
      if (action.payload === 'dineIn') state.context.scheduledFor = null
    },
    tableLeft(state) {
      state.context.table = null
      if (state.context.orderType === 'dineIn') state.context.orderType = 'pickup'
    },
    branchChanged(state, action: PayloadAction<string>) {
      state.context.branchId = action.payload
    },
    scheduleChanged(state, action: PayloadAction<string | null>) {
      state.context.scheduledFor = action.payload
    },
    zoneChanged(state, action: PayloadAction<string | null>) {
      state.context.zoneId = action.payload
    },

    lineAdded(state, action: PayloadAction<AddLinePayload>) {
      const cart = (state.carts[cartKeyFor(state.context)] ??= emptyCart())
      const line = toLine(action.payload)
      const existing = cart.lines.find((l) => l.key === line.key)
      if (existing) existing.quantity = clampQuantity(existing.quantity + line.quantity)
      else cart.lines.push(line)
      cart.updatedAt = Date.now()
    },
    /** Replaces a line after editing its choices; merges into another line if they now match. */
    lineEdited(state, action: PayloadAction<{ key: string; line: AddLinePayload }>) {
      const cart = state.carts[cartKeyFor(state.context)]
      if (!cart) return
      const index = cart.lines.findIndex((l) => l.key === action.payload.key)
      if (index < 0) return
      const next = toLine(action.payload.line)
      const twin = cart.lines.find((l, i) => i !== index && l.key === next.key)
      if (twin) {
        twin.quantity = clampQuantity(twin.quantity + next.quantity)
        cart.lines.splice(index, 1)
      } else {
        cart.lines[index] = next
      }
      cart.updatedAt = Date.now()
    },
    quantityChanged(state, action: PayloadAction<{ key: string; quantity: number }>) {
      const cart = state.carts[cartKeyFor(state.context)]
      if (!cart) return
      if (action.payload.quantity <= 0) {
        cart.lines = cart.lines.filter((l) => l.key !== action.payload.key)
      } else {
        const line = cart.lines.find((l) => l.key === action.payload.key)
        if (line) line.quantity = clampQuantity(action.payload.quantity)
      }
      cart.updatedAt = Date.now()
    },
    lineRemoved(state, action: PayloadAction<string>) {
      const cart = state.carts[cartKeyFor(state.context)]
      if (!cart) return
      cart.lines = cart.lines.filter((l) => l.key !== action.payload)
      cart.updatedAt = Date.now()
    },
    /** Adds several lines at once (reorder). */
    linesAdded(state, action: PayloadAction<AddLinePayload[]>) {
      for (const line of action.payload)
        cartSlice.caseReducers.lineAdded(state, { type: '', payload: line })
    },
    cartCleared(state) {
      state.carts[cartKeyFor(state.context)] = emptyCart()
    },
    promoApplied(state, action: PayloadAction<Promo | null>) {
      const cart = (state.carts[cartKeyFor(state.context)] ??= emptyCart())
      cart.promo = action.payload
    },
    kitchenNoteChanged(state, action: PayloadAction<string>) {
      const cart = (state.carts[cartKeyFor(state.context)] ??= emptyCart())
      cart.kitchenNote = action.payload.slice(0, 200)
    },
    /** After a successful order: empty the cart but keep the table (next round). */
    orderPlaced(state) {
      state.carts[cartKeyFor(state.context)] = emptyCart()
      state.context.scheduledFor = null
    },
  },
})

export const {
  tableScanned,
  orderTypeChanged,
  tableLeft,
  branchChanged,
  scheduleChanged,
  zoneChanged,
  lineAdded,
  lineEdited,
  quantityChanged,
  lineRemoved,
  linesAdded,
  cartCleared,
  promoApplied,
  kitchenNoteChanged,
  orderPlaced,
} = cartSlice.actions

export default cartSlice.reducer

/* ─── Selectors ─────────────────────────────────────────────────────────── */

type WithCart = { cart: CartState }

const EMPTY_CART: Cart = { lines: [], promo: null, kitchenNote: '', updatedAt: 0 }

export const selectOrderContext = (s: WithCart) => s.cart.context
export const selectActiveCart = (s: WithCart) =>
  s.cart.carts[cartKeyFor(s.cart.context)] ?? EMPTY_CART
export const selectCartCount = (s: WithCart) =>
  selectActiveCart(s).lines.reduce((sum, l) => sum + l.quantity, 0)
/** Quantity of an item across all its variants in the active cart (for the card stepper). */
export const selectItemQuantity = (itemId: string) => (s: WithCart) =>
  selectActiveCart(s)
    .lines.filter((l) => l.itemId === itemId)
    .reduce((sum, l) => sum + l.quantity, 0)
