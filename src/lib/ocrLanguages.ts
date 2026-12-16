// The languages the recogniser can read, each under its own name. Their files
// come from the @tesseract.js-data packages and are served from /ocr/.
export const LANGUAGES = {
  eng: { label: 'English', tag: 'en' },
  ron: { label: 'Română', tag: 'ro' },
  spa: { label: 'Español', tag: 'es' },
  fra: { label: 'Français', tag: 'fr' },
  deu: { label: 'Deutsch', tag: 'de' },
  por: { label: 'Português', tag: 'pt' },
  rus: { label: 'Русский', tag: 'ru' },
  hin: { label: 'हिन्दी', tag: 'hi' },
  ara: { label: 'العربية', tag: 'ar' },
  chi_sim: { label: '简体中文', tag: 'zh' },
} as const
export type Language = keyof typeof LANGUAGES

/** The one to start with: the language the page is in, or English. */
export function languageFor(tag: string): Language {
  const codes = Object.keys(LANGUAGES) as Language[]
  return codes.find((code) => tag.startsWith(LANGUAGES[code].tag)) ?? 'eng'
}
