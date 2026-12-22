import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

/** Sets the tab title ("Cart · Apex Aora") and restores the previous one on unmount. */
export function useDocumentTitle(title: string | null | undefined) {
  const { t } = useTranslation()
  useEffect(() => {
    const previous = document.title
    document.title = title ? `${title} · ${t('app.name')}` : t('app.name')
    return () => {
      document.title = previous
    }
  }, [title, t])
}
