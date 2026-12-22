import { setupWorker } from 'msw/browser'
import { reactivateMockWorker } from '@/services/api/mock-worker'
import { initDb } from './db'
import { handlers } from './handlers'

/** Loads (or seeds) the mock database, then starts intercepting requests. */
export async function startMockApi() {
  await initDb()
  const worker = setupWorker(...handlers)
  await worker.start({
    onUnhandledRequest: 'bypass',
    quiet: true,
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  })

  // A tab left in the background may come back to a restarted worker that no longer knows it.
  const wake = () => {
    if (document.visibilityState === 'visible') void reactivateMockWorker()
  }
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('focus', wake)
}
