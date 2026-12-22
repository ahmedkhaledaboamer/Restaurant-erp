import type {
  Address,
  AddressPayload,
  Customer,
  CustomerSession,
  LoyaltySummary,
  OtpRequestResult,
  ProfileFormValues,
} from '@/features/customer-account/schemas/customer.schema'
import type { CustomerOrder } from '@/features/order-tracking/schemas/order.schema'
import { http } from '../client'

/** Customer account (phone + OTP). Every call except the OTP pair needs the customer token. */
export const customerApi = {
  requestOtp: (phone: string) => http.post<OtpRequestResult>('/public/auth/otp', { phone }),
  verifyOtp: (requestId: string, code: string) =>
    http.post<CustomerSession>('/public/auth/otp/verify', { requestId, code }),
  logout: () => http.post<void>('/public/auth/logout'),

  me: () => http.get<Customer>('/public/me'),
  updateProfile: (payload: Partial<ProfileFormValues>) =>
    http.patch<Customer>('/public/me', payload),
  orders: (signal?: AbortSignal) => http.get<CustomerOrder[]>('/public/me/orders', { signal }),
  loyalty: () => http.get<LoyaltySummary>('/public/me/loyalty'),

  addresses: () => http.get<Address[]>('/public/me/addresses'),
  createAddress: (payload: AddressPayload) => http.post<Address>('/public/me/addresses', payload),
  updateAddress: (id: string, payload: Partial<AddressPayload>) =>
    http.patch<Address>(`/public/me/addresses/${id}`, payload),
  deleteAddress: (id: string) => http.delete<void>(`/public/me/addresses/${id}`),
  setDefaultAddress: (id: string) => http.post<Address[]>(`/public/me/addresses/${id}/default`),
}
