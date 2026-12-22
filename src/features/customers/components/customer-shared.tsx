import { Crown, Medal } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { FilterDef, FilterState } from '@/components/shared/data-table'
import { Badge } from '@/components/ui/badge'
import {
  LOYALTY_TIERS,
  type LoyaltyTier,
} from '@/features/customer-account/schemas/customer.schema'
import { useLocale } from '@/hooks/use-locale'
import { CUSTOMER_TAGS, type CustomerTag } from '../schemas/crm.schema'

const TAG_VARIANT: Record<CustomerTag, 'gold' | 'info' | 'warning' | 'success'> = {
  vip: 'gold',
  regular: 'info',
  atRisk: 'warning',
  new: 'success',
}

export function TierBadge({ tier }: { tier: LoyaltyTier }) {
  const { t } = useTranslation()
  const Icon = tier === 'gold' ? Crown : Medal
  return (
    <Badge variant={tier === 'gold' ? 'gold' : 'secondary'}>
      <Icon className="size-3" aria-hidden />
      {t(`crm.tiers.${tier}`)}
    </Badge>
  )
}

export function TagBadges({ tags }: { tags: CustomerTag[] }) {
  const { t } = useTranslation()
  if (!tags.length) return null
  return (
    <span className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <Badge key={tag} variant={TAG_VARIANT[tag]} className="px-1.5 py-0 text-[11px]">
          {t(`crm.tags.${tag}`)}
        </Badge>
      ))}
    </span>
  )
}

/** Filter definitions understood by GET /crm/customers (also used to build campaign audiences). */
export function useCustomerFilters(): FilterDef[] {
  const { t } = useTranslation()
  const { lang } = useLocale()
  return useMemo(() => {
    const monthName = (m: number) =>
      new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE' : 'en-AE', {
        month: 'long',
        timeZone: 'UTC',
      }).format(Date.UTC(2026, m - 1, 1))
    const yesNo = [
      { value: 'yes', label: t('common.yes') },
      { value: 'no', label: t('common.no') },
    ]
    return [
      {
        id: 'tier',
        label: t('crm.fields.tier'),
        type: 'multiSelect',
        options: LOYALTY_TIERS.map((x) => ({ value: x, label: t(`crm.tiers.${x}`) })),
      },
      {
        id: 'tags',
        label: t('crm.fields.tags'),
        type: 'multiSelect',
        options: CUSTOMER_TAGS.map((x) => ({ value: x, label: t(`crm.tags.${x}`) })),
      },
      { id: 'spent', label: t('crm.fields.totalSpent'), type: 'numberRange', unit: 'AED' },
      { id: 'visits', label: t('crm.fields.visits'), type: 'numberRange' },
      { id: 'points', label: t('crm.fields.points'), type: 'numberRange' },
      { id: 'lastVisit', label: t('crm.fields.lastVisit'), type: 'dateRange' },
      {
        id: 'inactiveDays',
        label: t('crm.fields.inactive'),
        type: 'select',
        options: [30, 60, 90, 180].map((d) => ({
          value: String(d),
          label: t('crm.fields.inactiveDays', { count: d }),
        })),
      },
      {
        id: 'birthdayMonth',
        label: t('crm.fields.birthdayMonth'),
        type: 'select',
        options: [
          { value: 'current', label: t('crm.fields.thisMonth') },
          ...Array.from({ length: 12 }, (_, i) => ({
            value: String(i + 1).padStart(2, '0'),
            label: monthName(i + 1),
          })),
        ],
      },
      {
        id: 'language',
        label: t('crm.fields.language'),
        type: 'select',
        options: [
          { value: 'en', label: 'English' },
          { value: 'ar', label: 'العربية' },
        ],
      },
      { id: 'optIn', label: t('crm.fields.marketingOptIn'), type: 'select', options: yesNo },
      { id: 'account', label: t('crm.fields.hasAccount'), type: 'select', options: yesNo },
      { id: 'createdAt', label: t('crm.fields.createdAt'), type: 'dateRange' },
    ] satisfies FilterDef[]
  }, [t, lang])
}

/** Saved segment (URL-style params) → DataTable filter state. */
export function segmentToFilters(params: Record<string, string>, defs: FilterDef[]): FilterState {
  const out: FilterState = {}
  for (const def of defs) {
    if (def.type === 'numberRange') {
      const min = params[`${def.id}Min`]
      const max = params[`${def.id}Max`]
      if (min != null || max != null)
        out[def.id] = {
          ...(min != null ? { min: Number(min) } : {}),
          ...(max != null ? { max: Number(max) } : {}),
        }
    } else if (def.type === 'dateRange') {
      const from = params[`${def.id}From`]
      const to = params[`${def.id}To`]
      if (from || to) out[def.id] = { ...(from ? { from } : {}), ...(to ? { to } : {}) }
    } else if (params[def.id]) {
      out[def.id] = def.type === 'select' ? params[def.id] : params[def.id]!.split(',')
    }
  }
  return out
}

/** DataTable filter state → URL-style params stored on a segment / campaign. */
export function filtersToSegment(filters: FilterState): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(filters)) {
    if (value == null) continue
    if (typeof value === 'string') {
      if (value) out[key] = value
    } else if (Array.isArray(value)) {
      if (value.length) out[key] = value.join(',')
    } else if ('from' in value || 'to' in value) {
      if (value.from) out[`${key}From`] = value.from
      if (value.to) out[`${key}To`] = value.to
    } else if ('min' in value || 'max' in value) {
      if (value.min != null) out[`${key}Min`] = String(value.min)
      if (value.max != null) out[`${key}Max`] = String(value.max)
    }
  }
  return out
}
