import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { storage } from '@/lib/storage'
import type { Customer, CustomerSession } from './schemas/customer.schema'

/** The storefront customer's session: separate from the staff session in `features/auth`. */
export interface CustomerState {
  token: string | null
  customer: Customer | null
}

export const CUSTOMER_STORAGE_KEY = 'customer'

const empty: CustomerState = { token: null, customer: null }

function loadInitial(): CustomerState {
  const saved = storage.get<CustomerState | null>(CUSTOMER_STORAGE_KEY, null)
  return saved?.token && saved.customer ? saved : empty
}

const customerSlice = createSlice({
  name: 'customer',
  initialState: loadInitial,
  reducers: {
    customerSignedIn(_state, action: PayloadAction<CustomerSession>) {
      return { token: action.payload.token, customer: action.payload.customer }
    },
    customerUpdated(state, action: PayloadAction<Customer>) {
      if (state.token) state.customer = action.payload
    },
    customerSignedOut() {
      return empty
    },
  },
})

export const { customerSignedIn, customerUpdated, customerSignedOut } = customerSlice.actions
export default customerSlice.reducer

export const selectCustomer = (s: { customer: CustomerState }) => s.customer.customer
export const selectIsCustomerSignedIn = (s: { customer: CustomerState }) =>
  Boolean(s.customer.token)
