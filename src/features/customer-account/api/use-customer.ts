import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { customerApi } from '@/services/api'
import type { Address, AddressPayload, ProfileFormValues } from '../schemas/customer.schema'
import { customerSignedIn, customerSignedOut, customerUpdated } from '../slice'

export const customerKeys = {
  all: ['customer'] as const,
  me: ['customer', 'me'] as const,
  orders: ['customer', 'orders'] as const,
  addresses: ['customer', 'addresses'] as const,
  loyalty: ['customer', 'loyalty'] as const,
}

const useSignedIn = () => useAppSelector((s) => Boolean(s.customer.token))

/* ─── Session ───────────────────────────────────────────────────────────── */

export function useRequestOtp() {
  return useMutation({ mutationFn: (phone: string) => customerApi.requestOtp(phone) })
}

export function useVerifyOtp() {
  const dispatch = useAppDispatch()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ requestId, code }: { requestId: string; code: string }) =>
      customerApi.verifyOtp(requestId, code),
    onSuccess: (session) => {
      qc.removeQueries({ queryKey: customerKeys.all })
      dispatch(customerSignedIn(session))
    },
  })
}

export function useCustomerSignOut() {
  const dispatch = useAppDispatch()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => customerApi.logout(),
    // Sign out locally even if the request fails: the token is simply forgotten
    onSettled: () => {
      dispatch(customerSignedOut())
      qc.removeQueries({ queryKey: customerKeys.all })
    },
  })
}

/* ─── Profile ───────────────────────────────────────────────────────────── */

export function useUpdateCustomerProfile() {
  const dispatch = useAppDispatch()
  return useMutation({
    mutationFn: (payload: Partial<ProfileFormValues>) => customerApi.updateProfile(payload),
    onSuccess: (customer) => dispatch(customerUpdated(customer)),
  })
}

export function useMyOrders() {
  return useQuery({
    queryKey: customerKeys.orders,
    queryFn: ({ signal }) => customerApi.orders(signal),
    enabled: useSignedIn(),
  })
}

export function useLoyalty() {
  return useQuery({
    queryKey: customerKeys.loyalty,
    queryFn: customerApi.loyalty,
    enabled: useSignedIn(),
  })
}

/* ─── Addresses ─────────────────────────────────────────────────────────── */

export function useAddresses() {
  return useQuery({
    queryKey: customerKeys.addresses,
    queryFn: customerApi.addresses,
    enabled: useSignedIn(),
    staleTime: 5 * 60_000,
  })
}

export function useSaveAddress() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id?: string; payload: AddressPayload }) =>
      id ? customerApi.updateAddress(id, payload) : customerApi.createAddress(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: customerKeys.addresses }),
  })
}

export function useDeleteAddress() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => customerApi.deleteAddress(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: customerKeys.addresses })
      const previous = qc.getQueryData<Address[]>(customerKeys.addresses)
      qc.setQueryData<Address[]>(customerKeys.addresses, (list) => list?.filter((a) => a.id !== id))
      return { previous }
    },
    onError: (_e, _id, ctx) => qc.setQueryData(customerKeys.addresses, ctx?.previous),
    onSettled: () => qc.invalidateQueries({ queryKey: customerKeys.addresses }),
  })
}

export function useSetDefaultAddress() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => customerApi.setDefaultAddress(id),
    onSuccess: (list) => qc.setQueryData(customerKeys.addresses, list),
  })
}
