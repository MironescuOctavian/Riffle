import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'

/**
 * The ten languages of the app, most spoken first, with each one's own name
 * so people can find theirs. English is bundled and is what any missing
 * text falls back to; the others are fetched when they are chosen.
 */
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'zh', name: '中文' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'es', name: 'Español' },
  { code: 'ar', name: 'العربية', rtl: true },
  { code: 'fr', name: 'Français' },
  { code: 'pt', name: 'Português' },
  { code: 'ru', name: 'Русский' },
  { code: 'de', name: 'Deutsch' },
  { code: 'ro', name: 'Română' },
] as const

export type LanguageCode = (typeof LANGUAGES)[number]['code']

export const LANGUAGE_KEY = 'riffle-lang'

const codes: string[] = LANGUAGES.map((l) => l.code)
const loaders = import.meta.glob<{ default: object }>(['./locales/*.json', '!./locales/en.json'])

async function loadLanguage(code: string) {
  if (code === 'en' || i18n.hasResourceBundle(code, 'translation')) return
  const load = loaders[`./locales/${code}.json`]
  if (load) i18n.addResourceBundle(code, 'translation', (await load()).default)
}

// With the English text bundled this finishes at once, so `t` works the
// moment this file is imported, in the app and in tests alike.
void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en: { translation: en } },
    fallbackLng: 'en',
    supportedLngs: codes,
    // "ro-RO" and "pt-BR" use the file of their language.
    load: 'languageOnly',
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: LANGUAGE_KEY,
      caches: ['localStorage'],
    },
    initAsync: false,
  })

// The page's language and direction follow the text, for screen readers,
// hyphenation and right to left layout.
function announce(code: string) {
  if (typeof document === 'undefined') return
  const base = code.split('-')[0]
  const language = LANGUAGES.find((l) => l.code === base)
  document.documentElement.lang = base
  document.documentElement.dir = language && 'rtl' in language && language.rtl ? 'rtl' : 'ltr'
  document.title = i18n.t('meta.title')
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute('content', i18n.t('meta.description'))
}
i18n.on('languageChanged', announce)

/** Loads the language the person had, or their browser's, before the first paint. */
export async function startI18n() {
  await loadLanguage(i18n.language.split('-')[0])
  await i18n.changeLanguage(i18n.language.split('-')[0])
  announce(i18n.language)
}

/** Switches the language, fetching its text first. */
export async function setLanguage(code: LanguageCode) {
  await loadLanguage(code)
  await i18n.changeLanguage(code)
}

export default i18n
