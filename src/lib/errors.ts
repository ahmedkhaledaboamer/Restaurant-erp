import { isApiError } from '@/services/api/client'
import i18n from './i18n'

/** Maps API error codes to translated, user-facing messages. */
export function getErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    const key = `errors.codes.${error.code}`
    if (i18n.exists(key)) return i18n.t(key)
    if (error.status >= 500) return i18n.t('errors.codes.SERVER_ERROR')
    if (error.status === 403) return i18n.t('errors.codes.FORBIDDEN')
    return error.message || i18n.t('errors.generic')
  }
  return i18n.t('errors.generic')
}
