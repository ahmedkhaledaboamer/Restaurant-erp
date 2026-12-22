import { USE_MOCKS } from './config'

/**
 * Mock mode only. Chrome stops an idle service worker (a background tab throttles MSW's keep-alive
 * ping), and the restarted Mock Service Worker has forgotten every tab: it lets their requests
 * through to the dev server, which answers 404. Announcing the tab again fixes it.
 * Resolves true once the worker confirms. Kept free of MSW imports so the API client can use it.
 */
export function reactivateMockWorker(timeout = 1500): Promise<boolean> {
  const sw = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker
  const controller = sw?.controller
  if (!USE_MOCKS || !sw || !controller) return Promise.resolve(false)

  return new Promise((resolve) => {
    const finish = (ok: boolean) => {
      clearTimeout(timer)
      sw.removeEventListener('message', onMessage)
      resolve(ok)
    }
    const onMessage = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type === 'MOCKING_ENABLED') finish(true)
    }
    const timer = setTimeout(() => finish(false), timeout)
    sw.addEventListener('message', onMessage)
    controller.postMessage('MOCK_ACTIVATE')
  })
}
