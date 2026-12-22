import { setupWorker } from 'msw/browser'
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
}
