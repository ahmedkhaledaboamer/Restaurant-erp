import { z } from 'zod'

export const CAMPAIGN_CHANNELS = ['whatsapp', 'sms', 'email'] as const
export type CampaignChannel = (typeof CAMPAIGN_CHANNELS)[number]

export const CAMPAIGN_STATUSES = ['draft', 'scheduled', 'sent'] as const
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number]

/** Variables a template can use. */
export const TEMPLATE_VARIABLES = ['name', 'points', 'tier', 'code'] as const

export interface CampaignStats {
  audience: number
  sent: number
  delivered: number
  opened: number
  clicked: number
  failed: number
}

export interface Campaign {
  id: string
  name: string
  segmentId: string | null
  /** Filters (GET /crm/customers params) defining the audience */
  filters: Record<string, string>
  channel: CampaignChannel
  subject: string
  templateEn: string
  templateAr: string
  promoCode: string | null
  status: CampaignStatus
  scheduledFor: string | null
  sentAt: string | null
  stats: CampaignStats
  createdAt: string
  createdBy: { id: string; name: string }
}

export const campaignFormSchema = z
  .object({
    name: z.string().trim().min(2, 'validation.minChars2').max(80),
    segmentId: z.string().nullable(),
    filters: z.record(z.string()),
    channel: z.enum(CAMPAIGN_CHANNELS),
    subject: z.string().max(120),
    templateEn: z.string().trim().min(5, 'validation.minChars5').max(640),
    templateAr: z.string().trim().min(5, 'validation.minChars5').max(640),
    promoCode: z.string().nullable(),
    sendMode: z.enum(['now', 'later', 'draft']),
    scheduledFor: z.string(),
  })
  .refine((v) => v.channel !== 'email' || v.subject.trim().length >= 2, {
    path: ['subject'],
    message: 'validation.required',
  })
  .refine((v) => v.sendMode !== 'later' || v.scheduledFor !== '', {
    path: ['scheduledFor'],
    message: 'validation.required',
  })
export type CampaignFormValues = z.input<typeof campaignFormSchema>
export type CampaignPayload = z.output<typeof campaignFormSchema>

/** Replaces {{variable}} placeholders. */
export function renderTemplate(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  )
}

export interface AudiencePreview {
  count: number
  sample: { name: string; points: number; tier: string }[]
}
