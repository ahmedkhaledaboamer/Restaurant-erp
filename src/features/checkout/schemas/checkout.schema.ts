import { z } from 'zod'
import {
  addressFormSchema,
  uaeMobileLocal,
} from '@/features/customer-account/schemas/customer.schema'
import type { OrderType } from '@/features/customer-menu/schemas/menu.schema'
import { PAYMENT_METHODS } from '@/features/order-tracking/schemas/order.schema'
import { cardBrand, isValidCardNumber, isValidCvc, isValidExpiry } from '../lib/card'

export const NEW_ADDRESS = 'new'

const base = z.object({
  branchId: z.string().nullable(),
  when: z.enum(['asap', 'scheduled']),
  scheduledFor: z.string().nullable(),
  /** A saved address id, or NEW_ADDRESS */
  addressId: z.string(),
  address: z.object({
    label: z.enum(['home', 'work', 'other']),
    zoneId: z.string(),
    building: z.string(),
    apartment: z.string(),
    street: z.string(),
    landmark: z.string(),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
  }),
  saveAddress: z.boolean(),
  name: z.string(),
  phone: z.string(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  card: z.object({
    number: z.string(),
    expiry: z.string(),
    cvc: z.string(),
    holder: z.string(),
  }),
})

export type CheckoutValues = z.infer<typeof base>

interface SchemaOptions {
  orderType: OrderType
  /** Apple Pay / Google Pay: the card form is not needed */
  isWalletPayment: () => boolean
}

/** Only what the chosen order type and payment method need is validated. */
export function checkoutSchema({ orderType, isWalletPayment }: SchemaOptions) {
  return base.superRefine((v, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message })

    if (orderType === 'pickup' && !v.branchId) issue(['branchId'], 'validation.branchRequired')
    if (orderType !== 'dineIn' && v.when === 'scheduled' && !v.scheduledFor)
      issue(['scheduledFor'], 'validation.slotRequired')

    if (orderType === 'delivery' && v.addressId === NEW_ADDRESS) {
      const parsed = addressFormSchema.safeParse(v.address)
      if (!parsed.success)
        for (const e of parsed.error.issues) issue(['address', ...e.path], e.message)
    }

    if (orderType !== 'dineIn') {
      if (v.name.trim().length < 2) issue(['name'], 'validation.minChars2')
      if (!uaeMobileLocal.safeParse(v.phone).success) issue(['phone'], 'validation.uaeMobile')
    }

    if (v.paymentMethod === 'online' && !isWalletPayment()) {
      const brand = cardBrand(v.card.number)
      if (!isValidCardNumber(v.card.number)) issue(['card', 'number'], 'validation.cardNumber')
      if (!isValidExpiry(v.card.expiry)) issue(['card', 'expiry'], 'validation.cardExpiry')
      if (!isValidCvc(v.card.cvc, brand)) issue(['card', 'cvc'], 'validation.cardCvc')
      if (v.card.holder.trim().length < 2) issue(['card', 'holder'], 'validation.minChars2')
    }
  })
}
