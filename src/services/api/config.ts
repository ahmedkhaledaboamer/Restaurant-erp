/**
 * ─── The ONE place to point the app at a different backend ────────────────
 *
 *  VITE_API_BASE_URL  → base URL for every request (default "/api")
 *  VITE_USE_MOCKS     → "false" disables Mock Service Worker so requests hit the real API
 *
 *  Nothing else in the app knows about URLs or mocks.
 */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '')

export const USE_MOCKS = (import.meta.env.VITE_USE_MOCKS ?? 'true') !== 'false'

export const SHOW_DEMO_CREDENTIALS =
  (import.meta.env.VITE_SHOW_DEMO_CREDENTIALS ?? (import.meta.env.DEV ? 'true' : 'false')) ===
    'true' && USE_MOCKS
