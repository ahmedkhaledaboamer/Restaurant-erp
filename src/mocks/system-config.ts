import {
  defaultSystemConfig,
  type PublicConfig,
  type RuntimeConfig,
  type SystemConfig,
} from '@/features/settings/schemas/system-config.schema'
import { db } from './db'

/** The settings record; databases saved before it existed get the defaults on first use. */
export function systemConfig(): SystemConfig {
  if (!db.config) db.config = defaultSystemConfig()
  return db.config
}

export function runtimeConfig(): RuntimeConfig {
  const { receipt, kitchen, channels, appearance } = systemConfig()
  return { receipt, kitchen, channels, appearance }
}

/** The storefront covers QR/web ordering: it is only open when the "online" channel is on. */
export function publicConfig(): PublicConfig {
  const { channels, appearance } = systemConfig()
  const { orderTypes: o, payments } = channels
  return {
    appearance,
    orderTypes: {
      delivery: o.online && o.delivery,
      pickup: o.online && o.takeaway,
      dineIn: o.online && o.dineIn,
    },
    payments: { ...payments },
  }
}
