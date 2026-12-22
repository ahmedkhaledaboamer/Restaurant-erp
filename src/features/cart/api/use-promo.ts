import { useMutation } from '@tanstack/react-query'
import type { OrderType } from '@/features/customer-menu/schemas/menu.schema'
import { storefrontApi } from '@/services/api'

export function useValidatePromo() {
  return useMutation({
    mutationFn: ({ code, orderType }: { code: string; orderType: OrderType }) =>
      storefrontApi.validatePromo(code, orderType),
  })
}
