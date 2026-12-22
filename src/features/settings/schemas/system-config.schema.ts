import { z } from 'zod'
import type { NotificationKind } from '@/features/notifications/schemas/notification.schema'
import { AGGREGATORS, STATIONS, type Station } from '@/features/orders/schemas/order.schema'

/* ─── Receipt layout ────────────────────────────────────────────────────── */

export const RECEIPT_LANGUAGES = ['both', 'en', 'ar'] as const
export const PAPER_WIDTHS = [80, 58] as const
export type PaperWidth = (typeof PAPER_WIDTHS)[number]

/** Fields the cashier can hide from the printed receipt (TRN stays: a tax invoice needs it). */
export const RECEIPT_TOGGLES = [
  'showLogo',
  'showAddress',
  'showPhone',
  'showCashier',
  'showWaiter',
  'showCustomer',
  'showModifiers',
  'showQr',
  'showTaxNote',
] as const
export type ReceiptToggle = (typeof RECEIPT_TOGGLES)[number]

const paperWidth = z.union([z.literal(80), z.literal(58)])

export const receiptLayoutSchema = z.object({
  defaultLanguage: z.enum(RECEIPT_LANGUAGES),
  paperWidth,
  headerEn: z.string().trim().max(120, 'validation.maxChars120'),
  headerAr: z.string().trim().max(120, 'validation.maxChars120'),
  footerEn: z.string().trim().max(160, 'validation.maxChars160'),
  footerAr: z.string().trim().max(160, 'validation.maxChars160'),
  showLogo: z.boolean(),
  showAddress: z.boolean(),
  showPhone: z.boolean(),
  showCashier: z.boolean(),
  showWaiter: z.boolean(),
  showCustomer: z.boolean(),
  showModifiers: z.boolean(),
  showQr: z.boolean(),
  showTaxNote: z.boolean(),
})
export type ReceiptLayout = z.infer<typeof receiptLayoutSchema>

export const DEFAULT_RECEIPT_LAYOUT: ReceiptLayout = {
  defaultLanguage: 'both',
  paperWidth: 80,
  headerEn: '',
  headerAr: '',
  footerEn: 'Thank you for dining with us!',
  footerAr: 'شكراً لزيارتكم!',
  showLogo: true,
  showAddress: true,
  showPhone: true,
  showCashier: true,
  showWaiter: true,
  showCustomer: true,
  showModifiers: true,
  showQr: true,
  showTaxNote: true,
}

/* ─── Kitchen stations & printers ───────────────────────────────────────── */

export const PRINTER_KINDS = ['receipt', 'kitchen', 'label'] as const
export const PRINTER_CONNECTIONS = ['network', 'usb', 'bluetooth'] as const

export const printerSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(2, 'validation.minChars2').max(60, 'validation.maxChars60'),
  kind: z.enum(PRINTER_KINDS),
  connection: z.enum(PRINTER_CONNECTIONS),
  /** IP address, USB port or Bluetooth name */
  address: z.string().trim().max(60, 'validation.maxChars60'),
  paperWidth,
  branchId: z.string().nullable(),
})
export type Printer = z.infer<typeof printerSchema>

export const stationConfigSchema = z.object({
  station: z.enum(STATIONS),
  printerId: z.string().nullable(),
  copies: z.coerce.number().int().min(1).max(3),
  /** Tickets also show on the kitchen display */
  kds: z.boolean(),
})
export type StationConfig = z.infer<typeof stationConfigSchema>

export const kitchenConfigSchema = z
  .object({
    printers: z.array(printerSchema).max(20),
    stations: z.array(stationConfigSchema),
    receiptPrinterId: z.string().nullable(),
  })
  .superRefine((v, ctx) => {
    const ids = new Set(v.printers.map((p) => p.id))
    v.stations.forEach((s, i) => {
      if (s.printerId && !ids.has(s.printerId))
        ctx.addIssue({
          code: 'custom',
          path: ['stations', i, 'printerId'],
          message: 'validation.required',
        })
      if (!s.printerId && !s.kds)
        ctx.addIssue({
          code: 'custom',
          path: ['stations', i, 'printerId'],
          message: 'validation.stationNeedsOutput',
        })
    })
  })
export type KitchenConfig = z.infer<typeof kitchenConfigSchema>

/* ─── Order channels & payments ─────────────────────────────────────────── */

export const ORDER_CHANNELS = ['dineIn', 'takeaway', 'delivery', 'online', 'aggregator'] as const
export type OrderChannel = (typeof ORDER_CHANNELS)[number]

export const PAYMENT_OPTIONS = ['cash', 'card', 'online', 'wallets'] as const
export type PaymentOption = (typeof PAYMENT_OPTIONS)[number]

export const channelsConfigSchema = z
  .object({
    orderTypes: z.object({
      dineIn: z.boolean(),
      takeaway: z.boolean(),
      delivery: z.boolean(),
      /** QR table ordering and the web storefront */
      online: z.boolean(),
      aggregator: z.boolean(),
    }),
    aggregators: z.array(
      z.object({
        id: z.enum(AGGREGATORS),
        enabled: z.boolean(),
        /** The restaurant's merchant / store id on the platform */
        storeId: z.string().trim().max(40, 'validation.maxChars60'),
      }),
    ),
    payments: z.object({
      cash: z.boolean(),
      card: z.boolean(),
      online: z.boolean(),
      /** Apple Pay / Google Pay buttons (need online payments) */
      wallets: z.boolean(),
    }),
    /** Tip buttons on the POS payment screen (percent) */
    tipPresets: z.array(z.coerce.number().int().min(1).max(30)).min(1).max(4),
    cardTerminal: z.string().trim().max(60, 'validation.maxChars60'),
  })
  .superRefine((v, ctx) => {
    if (!Object.values(v.orderTypes).some(Boolean))
      ctx.addIssue({ code: 'custom', path: ['orderTypes'], message: 'validation.oneChannel' })
    if (!v.payments.cash && !v.payments.card && !v.payments.online)
      ctx.addIssue({ code: 'custom', path: ['payments'], message: 'validation.onePayment' })
    if (v.payments.wallets && !v.payments.online)
      ctx.addIssue({
        code: 'custom',
        path: ['payments', 'wallets'],
        message: 'validation.walletsNeedOnline',
      })
  })
export type ChannelsConfig = z.infer<typeof channelsConfigSchema>

/* ─── Notifications ─────────────────────────────────────────────────────── */

const NOTIFICATION_KINDS = [
  'newOrder',
  'lowStock',
  'reservation',
  'refundRequest',
  'shiftStart',
  'systemUpdate',
  'outOfStock',
  'expiringStock',
  'priceIncrease',
  'invoiceOverdue',
  'documentExpiry',
  'leaveRequest',
] as const satisfies readonly NotificationKind[]

/** Notification kinds an admin can mute (grouped in the UI). */
export const NOTIFICATION_GROUPS: { key: string; kinds: NotificationKind[] }[] = [
  { key: 'operations', kinds: ['newOrder', 'reservation', 'refundRequest', 'shiftStart'] },
  { key: 'stock', kinds: ['lowStock', 'outOfStock', 'expiringStock', 'priceIncrease'] },
  { key: 'finance', kinds: ['invoiceOverdue'] },
  { key: 'people', kinds: ['documentExpiry', 'leaveRequest'] },
  { key: 'system', kinds: ['systemUpdate'] },
]
export const MUTABLE_KINDS = NOTIFICATION_GROUPS.flatMap((g) => g.kinds)

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'validation.time')

export const notificationPrefsSchema = z.object({
  muted: z.array(z.enum(NOTIFICATION_KINDS)),
  email: z.boolean(),
  whatsapp: z.boolean(),
  dailySummary: z.boolean(),
  dailySummaryTime: time,
})
export type NotificationPrefs = z.infer<typeof notificationPrefsSchema>

/* ─── Appearance ────────────────────────────────────────────────────────── */

export const BRAND_PRESETS = ['violet', 'indigo', 'ocean', 'emerald', 'rose', 'copper'] as const
export type BrandPreset = (typeof BRAND_PRESETS)[number]
export const RADII = ['sm', 'md', 'lg'] as const
export type Radius = (typeof RADII)[number]

export const appearanceSchema = z.object({
  preset: z.enum(BRAND_PRESETS),
  radius: z.enum(RADII),
})
export type Appearance = z.infer<typeof appearanceSchema>

/* ─── Whole config ──────────────────────────────────────────────────────── */

export interface SystemConfig {
  receipt: ReceiptLayout
  kitchen: KitchenConfig
  channels: ChannelsConfig
  notifications: NotificationPrefs
  appearance: Appearance
  updatedAt: string
}
export type ConfigSection = Exclude<keyof SystemConfig, 'updatedAt'>

/** What POS, KDS and receipts need (any signed-in user). */
export type RuntimeConfig = Pick<SystemConfig, 'receipt' | 'kitchen' | 'channels' | 'appearance'>

/** What the public storefront needs. */
export interface PublicConfig {
  appearance: Appearance
  orderTypes: { delivery: boolean; pickup: boolean; dineIn: boolean }
  payments: { cash: boolean; card: boolean; online: boolean; wallets: boolean }
}

export function defaultSystemConfig(now = new Date().toISOString()): SystemConfig {
  const stations: StationConfig[] = STATIONS.map((station: Station) => ({
    station,
    printerId: station === 'drinks' ? 'prn_bar' : 'prn_kitchen',
    copies: 1,
    kds: true,
  }))
  return {
    receipt: DEFAULT_RECEIPT_LAYOUT,
    kitchen: {
      printers: [
        {
          id: 'prn_front',
          name: 'Front counter',
          kind: 'receipt',
          connection: 'network',
          address: '192.168.1.50',
          paperWidth: 80,
          branchId: null,
        },
        {
          id: 'prn_kitchen',
          name: 'Kitchen pass',
          kind: 'kitchen',
          connection: 'network',
          address: '192.168.1.51',
          paperWidth: 80,
          branchId: null,
        },
        {
          id: 'prn_bar',
          name: 'Bar',
          kind: 'kitchen',
          connection: 'network',
          address: '192.168.1.52',
          paperWidth: 58,
          branchId: null,
        },
      ],
      stations,
      receiptPrinterId: 'prn_front',
    },
    channels: {
      orderTypes: { dineIn: true, takeaway: true, delivery: true, online: true, aggregator: true },
      aggregators: AGGREGATORS.map((id, i) => ({
        id,
        enabled: true,
        storeId: `APX-${1040 + i * 7}`,
      })),
      payments: { cash: true, card: true, online: true, wallets: true },
      tipPresets: [5, 10, 15],
      cardTerminal: 'Network International · Ingenico Move/5000',
    },
    notifications: {
      muted: [],
      email: true,
      whatsapp: false,
      dailySummary: true,
      dailySummaryTime: '23:30',
    },
    appearance: { preset: 'violet', radius: 'md' },
    updatedAt: now,
  }
}

/* ─── Data tools ────────────────────────────────────────────────────────── */

export const DATA_ENTITIES = ['menuItems', 'ingredients', 'customers', 'suppliers'] as const
export type DataEntity = (typeof DATA_ENTITIES)[number]

export interface ImportResult {
  received: number
  created: number
  updated: number
  skipped: number
  /** The mock validates and counts; it does not change records */
  simulated: true
}

/* ─── Delivery zones ────────────────────────────────────────────────────── */

const money = (max: number) =>
  z.coerce.number({ invalid_type_error: 'validation.number' }).min(0, 'validation.min0').max(max)

export const zoneFormSchema = z
  .object({
    nameEn: z.string().trim().min(2, 'validation.minChars2').max(60, 'validation.maxChars60'),
    nameAr: z.string().trim().min(2, 'validation.minChars2').max(60, 'validation.maxChars60'),
    branchId: z.string().min(1, 'validation.required'),
    fee: money(200),
    minOrder: money(2000),
    /** Empty = never free */
    freeDeliveryOver: z.union([money(5000), z.literal('').transform(() => null), z.null()]),
    etaMin: z.coerce.number().int('validation.integer').min(5).max(180),
    etaMax: z.coerce.number().int('validation.integer').min(5).max(240),
  })
  .refine((v) => v.etaMax >= v.etaMin, { path: ['etaMax'], message: 'validation.etaRange' })
export type ZoneFormInput = z.input<typeof zoneFormSchema>
export type ZoneFormValues = z.output<typeof zoneFormSchema>
