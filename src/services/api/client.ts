import { network } from '@/lib/network'
import { API_BASE_URL, USE_MOCKS } from './config'
import { reactivateMockWorker } from './mock-worker'
import type { ApiErrorBody } from './types'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors?: Record<string, string>
  readonly details?: Record<string, unknown>

  constructor(status: number, body: Partial<ApiErrorBody>) {
    super(body.message ?? `Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.code = body.code ?? (status === 0 ? 'NETWORK_ERROR' : `HTTP_${status}`)
    this.fieldErrors = body.fieldErrors
    this.details = body.details
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError

/* ─── Runtime wiring (set once from app/providers) ─────────────────────── */

interface ClientConfig {
  /** Staff session (admin app) */
  getToken: () => string | null
  /** Customer session (public storefront, every `/public/*` endpoint) */
  getCustomerToken: () => string | null
  getLanguage: () => string
  onUnauthorized: () => void
  onCustomerUnauthorized: () => void
}

/** Storefront endpoints live under this prefix and authenticate with the customer token. */
export const PUBLIC_PREFIX = '/public/'

let config: ClientConfig = {
  getToken: () => null,
  getCustomerToken: () => null,
  getLanguage: () => 'en',
  onUnauthorized: () => {},
  onCustomerUnauthorized: () => {},
}

export function configureApiClient(next: Partial<ClientConfig>) {
  config = { ...config, ...next }
}

/* ─── Request ──────────────────────────────────────────────────────────── */

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

interface RequestOptions {
  params?: URLSearchParams
  body?: unknown
  signal?: AbortSignal
}

async function request<T>(method: Method, path: string, options: RequestOptions = {}): Promise<T> {
  const qs = options.params?.toString()
  const url = `${API_BASE_URL}${path}${qs ? `?${qs}` : ''}`
  const isPublic = path.startsWith(PUBLIC_PREFIX)
  const token = isPublic ? config.getCustomerToken() : config.getToken()

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': config.getLanguage(),
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  // Staff screens honour the device's connection (and the POS "simulate offline" switch)
  if (!isPublic && !network.isOnline())
    throw new ApiError(0, { code: 'NETWORK_ERROR', message: 'You are offline' })

  const body = options.body !== undefined ? JSON.stringify(options.body) : undefined
  const send = async () => {
    try {
      return await fetch(url, { method, headers, body, signal: options.signal })
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw error
      throw new ApiError(0, { code: 'NETWORK_ERROR', message: 'Network error' })
    }
  }

  let response = await send()
  // Mock errors are always JSON. A bare error means the mock worker let the request through
  // after Chrome restarted it (see mock-worker.ts): announce the tab again and retry once.
  if (
    USE_MOCKS &&
    !response.ok &&
    !response.headers.get('content-type')?.includes('json') &&
    (await reactivateMockWorker())
  ) {
    response = await send()
  }

  if (response.status === 204) return undefined as T

  const text = await response.text()
  let data: unknown = undefined
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = undefined
    }
  }

  if (!response.ok) {
    if (response.status === 401 && token) {
      if (isPublic) config.onCustomerUnauthorized()
      else config.onUnauthorized()
    }
    throw new ApiError(response.status, (data as Partial<ApiErrorBody>) ?? {})
  }

  return data as T
}

export const http = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'body'>) =>
    request<T>('GET', path, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('POST', path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('PUT', path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('PATCH', path, { ...options, body }),
  delete: <T>(path: string, options?: RequestOptions) => request<T>('DELETE', path, options),
}
