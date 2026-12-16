import type { PageItem } from '../store/types'
import type { ExportOptions } from './stamp'
import type { NamedFile } from './zip'

// What the page and the export worker say to each other. Everything in a
// message is plain data, so it can cross the worker boundary.

export type Request =
  | Task
  // Hands over the bytes of a source file. Sent once per file, since the
  // worker keeps them for later exports.
  | { type: 'source'; id: string; bytes: Uint8Array }
  // One output PDF per group of pages.
  | { type: 'groups'; requestId: number; groups: PageItem[][]; options: ExportOptions }
  // One page of the finished document, for the preview in the Document dialog.
  | {
      type: 'preview'
      requestId: number
      page: PageItem
      index: number
      total: number
      options: ExportOptions
    }

// The other slow jobs run in the same place.
export type Task =
  | { type: 'zip'; requestId: number; files: NamedFile[] }
  | { type: 'image'; requestId: number; file: File }

export type Response =
  | { requestId: number; kind: 'progress'; done: number; total: number }
  | { requestId: number; kind: 'done'; files: Uint8Array[] }
  | { requestId: number; kind: 'error'; message: string }
