import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, http } from './client'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const devServer404 = () => new Response('', { status: 404 })

/** A service worker that answers MOCK_ACTIVATE the way mockServiceWorker.js does. */
function stubMockWorker() {
  const listeners = new Set<(e: MessageEvent) => void>()
  const postMessage = vi.fn((message: string) => {
    if (message === 'MOCK_ACTIVATE')
      queueMicrotask(() =>
        listeners.forEach((l) => l({ data: { type: 'MOCKING_ENABLED' } } as MessageEvent)),
      )
  })
  vi.stubGlobal('navigator', {
    serviceWorker: {
      controller: { postMessage },
      addEventListener: (_: string, l: (e: MessageEvent) => void) => listeners.add(l),
      removeEventListener: (_: string, l: (e: MessageEvent) => void) => listeners.delete(l),
    },
  })
  return postMessage
}

afterEach(() => vi.unstubAllGlobals())

describe('api client in mock mode', () => {
  it('re-announces the tab and retries once when the mock worker let a request through', async () => {
    const postMessage = stubMockWorker()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(devServer404())
      .mockResolvedValueOnce(json({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(http.post('/auth/login', { email: 'a@b.c' })).resolves.toEqual({ ok: true })
    expect(postMessage).toHaveBeenCalledWith('MOCK_ACTIVATE')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ email: 'a@b.c' }))
  })

  it('does not retry real mock errors (they are JSON)', async () => {
    const postMessage = stubMockWorker()
    const fetchMock = vi
      .fn()
      .mockResolvedValue(json({ code: 'INVALID_CREDENTIALS', message: 'Wrong password' }, 401))
    vi.stubGlobal('fetch', fetchMock)

    const error = await http.post('/auth/login', {}).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).code).toBe('INVALID_CREDENTIALS')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(postMessage).not.toHaveBeenCalled()
  })

  it('does not retry when no service worker controls the page', async () => {
    vi.stubGlobal('navigator', { serviceWorker: { controller: null } })
    const fetchMock = vi.fn().mockResolvedValue(devServer404())
    vi.stubGlobal('fetch', fetchMock)

    const error = await http.get('/menu').catch((e: unknown) => e)
    expect((error as ApiError).status).toBe(404)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
