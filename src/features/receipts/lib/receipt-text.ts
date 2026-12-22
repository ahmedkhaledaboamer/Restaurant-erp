import { formatCurrency, formatDateTime, formatTime } from '@/lib/format'
import i18n from '@/lib/i18n'

/** Receipts print in English, Arabic, or both (UAE tax invoices are often bilingual). */
export type ReceiptLanguage = 'en' | 'ar' | 'both'

type Bilingual = { nameEn: string; nameAr: string }

/**
 * Text helpers bound to a receipt language. Both language bundles must be loaded first
 * (`ensureLanguage`) — the print preview does that.
 */
export function receiptText(language: ReceiptLanguage) {
  const en = i18n.getFixedT('en')
  const ar = i18n.getFixedT('ar')
  const lang = language === 'ar' ? 'ar' : 'en'
  const one = language === 'ar' ? ar : en
  const label = (key: string, options?: Record<string, unknown>) =>
    language === 'both' ? `${en(key, options)} / ${ar(key, options)}` : String(one(key, options))
  return {
    language,
    dir: (language === 'ar' ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
    /** A label in the receipt language ("Subtotal / المجموع الفرعي" when bilingual) */
    label,
    /** A stored reason code (void, refund…) — free text prints as typed */
    reason: (group: string, value: string) =>
      i18n.exists(`ops.${group}.${value}`) ? label(`ops.${group}.${value}`) : value,
    /** The primary name, and the secondary one when bilingual */
    names: (entity: Bilingual): [string, string | null] =>
      language === 'both'
        ? [entity.nameEn, entity.nameAr && entity.nameAr !== entity.nameEn ? entity.nameAr : null]
        : [language === 'ar' ? entity.nameAr || entity.nameEn : entity.nameEn, null],
    money: (amount: number) => formatCurrency(amount, lang),
    dateTime: (value: string) => formatDateTime(value, lang),
    time: (value: string) => formatTime(value, lang),
  }
}

export type ReceiptText = ReturnType<typeof receiptText>
