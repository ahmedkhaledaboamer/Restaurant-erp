import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { Role } from '../schemas/role.schema'

/**
 * System roles ship with a stock English description. While it is unchanged we show the
 * stock text in the current language; once someone edits it, their text is shown as written.
 */
export function useRoleDescription() {
  const { t, i18n } = useTranslation()
  return useCallback(
    (role: Pick<Role, 'key' | 'description'>) => {
      if (!role.key) return role.description
      const key = `roles.systemDescriptions.${role.key}`
      const stock = i18n.getFixedT('en')(key)
      return role.description === stock ? t(key) : role.description
    },
    [t, i18n],
  )
}
