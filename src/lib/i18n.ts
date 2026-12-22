import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { storage } from '@/lib/storage'

export const LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN', dir: 'ltr' },
  { code: 'ar', label: 'العربية', short: 'ع', dir: 'rtl' },
] as const

export type LanguageCode = (typeof LANGUAGES)[number]['code']

/** Each language is its own chunk: customers only download the one they read. */
const LOADERS: Record<LanguageCode, () => Promise<{ default: Record<string, unknown> }>> = {
  en: () => import('@/locales/en.json'),
  ar: () => import('@/locales/ar.json'),
}

/** Saved choice first; on a first visit, follow the browser (Arabic or English). */
export function preferredLanguage(): LanguageCode {
  const saved = storage.get<{ language?: string }>('ui', {}).language
  if (saved === 'ar' || saved === 'en') return saved
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ar')
    ? 'ar'
    : 'en'
}

async function loadLanguage(lang: LanguageCode) {
  if (i18n.hasResourceBundle(lang, 'translation')) return
  const { default: resources } = await LOADERS[lang]()
  i18n.addResourceBundle(lang, 'translation', resources)
}

const initialLanguage = preferredLanguage()

/** Resolves once the first language is loaded: render after this. */
export const i18nReady = LOADERS[initialLanguage]().then(({ default: resources }) =>
  i18n.use(initReactI18next).init({
    resources: { [initialLanguage]: { translation: resources } },
    lng: initialLanguage,
    // Both files always hold the same keys (npm run i18n:check), so no fallback download is needed.
    fallbackLng: false,
    interpolation: { escapeValue: false },
    returnNull: false,
  }),
)

let requested: LanguageCode = initialLanguage

/** Makes sure a language's strings are loaded without switching to it (bilingual receipts). */
export async function ensureLanguage(lang: LanguageCode) {
  await i18nReady
  await loadLanguage(lang)
}

/** Loads the language's chunk if needed, then switches (the latest request wins). */
export async function changeLanguage(lang: LanguageCode) {
  requested = lang
  await i18nReady
  await loadLanguage(lang)
  if (requested === lang && i18n.language !== lang) await i18n.changeLanguage(lang)
}

export function applyDocumentLanguage(lang: LanguageCode) {
  const root = document.documentElement
  root.lang = lang
  root.dir = lang === 'ar' ? 'rtl' : 'ltr'
}

export default i18n
