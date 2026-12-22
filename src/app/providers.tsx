import { DirectionProvider } from '@radix-ui/react-direction'
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect } from 'react'
import { Provider as ReduxProvider } from 'react-redux'
import { ConfirmProvider } from '@/components/shared/confirm-dialog'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { loggedOut } from '@/features/auth/slice'
import { applyCachedBrand, BrandSync } from '@/features/settings/components/brand-sync'
import { customerSignedOut } from '@/features/customer-account/slice'
import { useResolvedTheme } from '@/hooks/use-theme'
import { applyDocumentLanguage, changeLanguage } from '@/lib/i18n'
import { configureApiClient } from '@/services/api/client'
import { useAppSelector } from './hooks'
import { queryClient } from './query-client'
import { router } from './router'
import { store } from './store'

/* Wire the API client to the store once (token, language, 401 handling). */
configureApiClient({
  getToken: () => store.getState().auth.token,
  getCustomerToken: () => store.getState().customer.token,
  getLanguage: () => store.getState().ui.language,
  onUnauthorized: () => {
    if (!store.getState().auth.token) return
    store.dispatch(loggedOut())
    queryClient.clear()
    void router.invalidate()
  },
  /* The customer is just signed out: guests can keep browsing and ordering. */
  onCustomerUnauthorized: () => {
    if (!store.getState().customer.token) return
    store.dispatch(customerSignedOut())
    queryClient.removeQueries({ queryKey: ['customer'] })
  },
})

applyCachedBrand()

/** Keeps <html lang/dir/class> and i18next in sync with Redux UI preferences. */
function DocumentSync() {
  const language = useAppSelector((s) => s.ui.language)
  const theme = useResolvedTheme()

  useEffect(() => {
    let current = true
    // The other language's strings may need a download: flip dir/lang together with the text.
    void changeLanguage(language).then(() => {
      if (current) applyDocumentLanguage(language)
    })
    return () => {
      current = false
    }
  }, [language])

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('[&_*]:!transition-none')
    root.classList.toggle('dark', theme === 'dark')
    root.style.colorScheme = theme
    const id = requestAnimationFrame(() => root.classList.remove('[&_*]:!transition-none'))
    return () => cancelAnimationFrame(id)
  }, [theme])

  return null
}

function DirectionalProviders() {
  const language = useAppSelector((s) => s.ui.language)
  return (
    <DirectionProvider dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <TooltipProvider delayDuration={300}>
        <ConfirmProvider>
          <DocumentSync />
          <BrandSync />
          <RouterProvider router={router} />
          <Toaster />
        </ConfirmProvider>
      </TooltipProvider>
    </DirectionProvider>
  )
}

/** Dev-only. Kept on the sidebar (start) side so it never covers drawer actions, which open at the end. */
function QueryDevtools() {
  const language = useAppSelector((s) => s.ui.language)
  return <ReactQueryDevtools buttonPosition={language === 'ar' ? 'bottom-right' : 'bottom-left'} />
}

export function AppProviders() {
  return (
    <ReduxProvider store={store}>
      <QueryClientProvider client={queryClient}>
        <DirectionalProviders />
        {import.meta.env.DEV && <QueryDevtools />}
      </QueryClientProvider>
    </ReduxProvider>
  )
}
