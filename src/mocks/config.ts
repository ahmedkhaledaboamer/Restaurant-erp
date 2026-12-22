import { storage } from '@/lib/storage'

/** Runtime knobs for the mock API (editable from Settings → Preferences in mock mode). */
export interface MockConfig {
  minLatency: number
  maxLatency: number
  /** 0..1 probability that a read request fails with HTTP 500 */
  errorRate: number
}

export const DEFAULT_MOCK_CONFIG: MockConfig = {
  minLatency: 300,
  maxLatency: 800,
  errorRate: 0.05,
}

const KEY = 'mock'
export const MOCK_DB_KEY = 'mockdb'

export const getMockConfig = (): MockConfig => ({
  ...DEFAULT_MOCK_CONFIG,
  ...storage.get<Partial<MockConfig>>(KEY, {}),
})

export const setMockConfig = (config: MockConfig) => storage.set(KEY, config)

/** Wipes the in-browser mock database; it is re-seeded on next load. */
export const resetMockDatabase = () => storage.remove(MOCK_DB_KEY)
