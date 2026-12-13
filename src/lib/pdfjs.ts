import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

// pdf.js hands the buffer it is given over to its worker, which leaves the
// original empty. Every load gets its own copy so our bytes stay usable
// for exporting later.
const open = new Map<string, ReturnType<typeof pdfjs.getDocument>>()

export function openDocument(id: string, bytes: Uint8Array, password?: string) {
  const task = pdfjs.getDocument({ data: bytes.slice(), password })
  open.set(id, task)
  return task.promise
}

export function getOpenDocument(id: string) {
  const task = open.get(id)
  if (!task) throw new Error(`No open document for source ${id}`)
  return task.promise
}

export function closeDocument(id: string) {
  void open.get(id)?.destroy()
  open.delete(id)
}

export const isPasswordError = (err: unknown) =>
  err instanceof Error && err.name === 'PasswordException'
