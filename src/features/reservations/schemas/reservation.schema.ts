import { z } from 'zod'

export const RESERVATION_STATUSES = [
  'pending',
  'confirmed',
  'seated',
  'completed',
  'noShow',
  'cancelled',
] as const
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number]
/** Statuses that hold a table */
export const ACTIVE_RESERVATION_STATUSES: ReservationStatus[] = ['pending', 'confirmed', 'seated']

export const OCCASIONS = ['none', 'birthday', 'anniversary', 'business', 'date', 'other'] as const
export type Occasion = (typeof OCCASIONS)[number]

export const RESERVATION_SOURCES = ['phone', 'web', 'walkIn', 'app'] as const
export type ReservationSource = (typeof RESERVATION_SOURCES)[number]

export const MESSAGE_CHANNELS = ['whatsapp', 'sms'] as const
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number]
export const MESSAGE_TEMPLATES = ['confirmation', 'reminder', 'thankYou'] as const
export type MessageTemplate = (typeof MESSAGE_TEMPLATES)[number]

export interface ReservationMessage {
  channel: MessageChannel
  template: MessageTemplate
  at: string
  by: string
}

export interface Reservation {
  id: string
  code: string
  branchId: string
  customerId: string | null
  name: string
  phone: string
  partySize: number
  /** YYYY-MM-DD and HH:mm (Dubai) */
  date: string
  time: string
  durationMinutes: number
  tableIds: string[]
  tableNumbers: number[]
  areaId: string | null
  occasion: Occasion
  notes: string
  status: ReservationStatus
  deposit: { amount: number; status: 'none' | 'pending' | 'paid' | 'refunded' }
  source: ReservationSource
  messages: ReservationMessage[]
  createdAt: string
  updatedAt: string
}

export interface TimelineTable {
  id: string
  number: number
  seats: number
  areaId: string
  areaNameEn: string
  areaNameAr: string
}

export interface ReservationTimeline {
  date: string
  branchId: string
  tables: TimelineTable[]
  reservations: Reservation[]
  /** Service hours shown on the timeline (HH:mm) */
  open: string
  close: string
}

export interface WaitlistEntry {
  id: string
  branchId: string
  name: string
  phone: string
  partySize: number
  quotedMinutes: number
  addedAt: string
  status: 'waiting' | 'seated' | 'left'
  notes: string
}

export interface TableSuggestion extends TimelineTable {
  fit: number
}

export const reservationFormSchema = z.object({
  branchId: z.string().min(1, 'validation.required'),
  customerId: z.string().nullable(),
  name: z.string().trim().min(2, 'validation.minChars2').max(80),
  phone: z
    .string()
    .transform((v) =>
      v
        .replace(/[\s-]/g, '')
        .replace(/^0/, '')
        .replace(/^\+?971/, ''),
    )
    .refine((v) => /^5\d{8}$/.test(v), 'validation.uaeMobile'),
  partySize: z.coerce.number().int().min(1, 'validation.positive').max(40),
  date: z.string().min(1, 'validation.required'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'validation.required'),
  durationMinutes: z.coerce.number().int().min(30).max(360),
  tableIds: z.array(z.string()),
  occasion: z.enum(OCCASIONS),
  notes: z.string().max(300),
  depositAmount: z.coerce.number().min(0),
  source: z.enum(RESERVATION_SOURCES),
  status: z.enum(RESERVATION_STATUSES),
})
export type ReservationFormValues = z.input<typeof reservationFormSchema>
export type ReservationPayload = z.output<typeof reservationFormSchema>

export const waitlistFormSchema = z.object({
  name: z.string().trim().min(2, 'validation.minChars2').max(80),
  phone: z
    .string()
    .transform((v) =>
      v
        .replace(/[\s-]/g, '')
        .replace(/^0/, '')
        .replace(/^\+?971/, ''),
    )
    .refine((v) => /^5\d{8}$/.test(v), 'validation.uaeMobile'),
  partySize: z.coerce.number().int().min(1).max(40),
  quotedMinutes: z.coerce.number().int().min(0).max(240),
  notes: z.string().max(200),
})
export type WaitlistFormValues = z.input<typeof waitlistFormSchema>
export type WaitlistPayload = z.output<typeof waitlistFormSchema>
