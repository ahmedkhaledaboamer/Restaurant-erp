import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles/fonts'
import '@/styles/globals.css'
import { i18nReady } from '@/lib/i18n'
import { AppProviders } from '@/app/providers'
import { USE_MOCKS } from '@/services/api/config'

/** Starts Mock Service Worker when VITE_USE_MOCKS !== "false" (lazy: faker never ships otherwise). */
async function enableMocking() {
  if (!USE_MOCKS) return
  const { startMockApi } = await import('@/mocks/browser')
  await startMockApi()
}

void Promise.all([enableMocking(), i18nReady]).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppProviders />
    </StrictMode>,
  )
})
