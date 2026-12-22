import { configureStore } from '@reduxjs/toolkit'
import authReducer, { type AuthState, SESSION_STORAGE_KEY } from '@/features/auth/slice'
import cartReducer, { CART_STORAGE_KEY } from '@/features/cart/slice'
import customerReducer, { CUSTOMER_STORAGE_KEY } from '@/features/customer-account/slice'
import { storage } from '@/lib/storage'
import uiReducer, { UI_STORAGE_KEY } from './ui-slice'

export const store = configureStore({
  reducer: {
    auth: authReducer,
    ui: uiReducer,
    cart: cartReducer,
    customer: customerReducer,
  },
})

export type AppStore = typeof store
export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch

/* ─── Persistence ───────────────────────────────────────────────────────────
 * UI preferences → localStorage.
 * Session → localStorage when "remember me" is checked, otherwise sessionStorage.
 * Storefront cart and customer session → localStorage.
 */
let lastUi: RootState['ui'] | undefined
let lastAuth: AuthState | undefined
let lastCart: RootState['cart'] | undefined
let lastCustomer: RootState['customer'] | undefined

store.subscribe(() => {
  const { ui, auth, cart, customer } = store.getState()
  if (cart !== lastCart) {
    lastCart = cart
    storage.set(CART_STORAGE_KEY, cart)
  }
  if (customer !== lastCustomer) {
    lastCustomer = customer
    if (customer.token) storage.set(CUSTOMER_STORAGE_KEY, customer)
    else storage.remove(CUSTOMER_STORAGE_KEY)
  }
  if (ui !== lastUi) {
    lastUi = ui
    storage.set(UI_STORAGE_KEY, ui)
  }
  if (auth !== lastAuth) {
    lastAuth = auth
    storage.remove(SESSION_STORAGE_KEY, 'local')
    storage.remove(SESSION_STORAGE_KEY, 'session')
    if (auth.token) storage.set(SESSION_STORAGE_KEY, auth, auth.remember ? 'local' : 'session')
  }
})
