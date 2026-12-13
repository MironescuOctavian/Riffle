import latin400 from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url'
import latinExt400 from '@fontsource/noto-sans/files/noto-sans-latin-ext-400-normal.woff?url'
import latin700 from '@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff?url'
import latinExt700 from '@fontsource/noto-sans/files/noto-sans-latin-ext-700-normal.woff?url'
import type { FontFile } from './pdfFonts'

// The font files that go into a PDF. They are static files rather than the
// variable ones the interface uses, since embedding a variable font would
// only get its default weight. Each is fetched the first time a PDF needs
// letters Helvetica does not have, then kept by the browser.
const URLS: Record<FontFile, string> = {
  'latin-400': latin400,
  'latin-ext-400': latinExt400,
  'latin-700': latin700,
  'latin-ext-700': latinExt700,
}

export async function loadFontFile(file: FontFile): Promise<ArrayBuffer> {
  const response = await fetch(URLS[file])
  if (!response.ok) throw new Error(`Could not load the font ${file}`)
  return response.arrayBuffer()
}
