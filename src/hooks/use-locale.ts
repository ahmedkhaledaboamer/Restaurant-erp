import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import * as f from '@/lib/format'

type Bilingual = { nameEn: string; nameAr: string }
type BilingualRole = { roleNameEn: string; roleNameAr: string }

/** Current language, direction and formatters bound to it (re-render on language change). */
export function useLocale() {
  const { i18n } = useTranslation()
  const lang: f.Lang = i18n.language === 'ar' ? 'ar' : 'en'

  return useMemo(
    () => ({
      lang,
      dir: (lang === 'ar' ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
      isRtl: lang === 'ar',
      /** Pick the right field of a bilingual entity */
      localized: (entity: Bilingual | null | undefined) =>
        entity ? (lang === 'ar' ? entity.nameAr || entity.nameEn : entity.nameEn) : '',
      /** Pick between an English and an Arabic text (falls back to English) */
      pick: (en: string, ar: string) => (lang === 'ar' ? ar || en : en),
      roleName: (entity: BilingualRole | null | undefined) =>
        entity ? (lang === 'ar' ? entity.roleNameAr : entity.roleNameEn) : '',
      currency: (n: number) => f.formatCurrency(n, lang),
      currencyCompact: (n: number) => f.formatCurrencyCompact(n, lang),
      number: f.formatNumber,
      percent: f.formatPercent,
      date: (d: Parameters<typeof f.formatDate>[0]) => f.formatDate(d, lang),
      dateTime: (d: Parameters<typeof f.formatDateTime>[0]) => f.formatDateTime(d, lang),
      time: (d: Parameters<typeof f.formatTime>[0]) => f.formatTime(d, lang),
      /** "7:00 AM" — the 12-hour clock customers expect */
      clock: (d: Parameters<typeof f.formatClock>[0]) => f.formatClock(d, lang),
      weekday: (d: Parameters<typeof f.formatWeekday>[0]) => f.formatWeekday(d, lang),
      relative: (d: Parameters<typeof f.formatRelative>[0]) => f.formatRelative(d, lang),
      phone: f.formatPhone,
    }),
    [lang],
  )
}
