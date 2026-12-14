// The languages the recogniser can read. Their files are served from /ocr/.
export const LANGUAGES = {
  eng: { label: 'English' },
  ron: { label: 'Romanian' },
} as const
export type Language = keyof typeof LANGUAGES
