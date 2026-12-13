import { zipSync } from 'fflate'

export type NamedFile = { name: string; bytes: Uint8Array }

// PDFs are already compressed, so entries are stored as they are. That
// keeps zipping quick and costs almost nothing in size.
export function zipFiles(files: NamedFile[]): Uint8Array<ArrayBuffer> {
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {}
  for (const { name, bytes } of files) {
    if (name in entries) throw new Error(`Duplicate file name in ZIP: ${name}`)
    entries[name] = [bytes, { level: 0 }]
  }
  return zipSync(entries) as Uint8Array<ArrayBuffer>
}
