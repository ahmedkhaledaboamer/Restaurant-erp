import i18n from '@/lib/i18n'

export type ReasonGroup =
  'voidReason' | 'discountReason' | 'refundReason' | 'cancelReason' | 'cashReason'

/** Label of a stored reason code; free text (the "Other" reason) shows as typed. */
export function reasonLabel(group: ReasonGroup, value: string | null | undefined) {
  if (!value) return ''
  const key = `ops.${group}.${value}`
  return i18n.exists(key) ? i18n.t(key) : value
}
