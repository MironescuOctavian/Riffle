import type { Source } from '../store/types'
import { exportGroups, exportPreview } from './exportPdf'
import type { Request, Response } from './exportProtocol'

/**
 * The code that runs inside the export worker: it keeps the source files it
 * was given and answers requests to build PDFs from them. It does not know
 * about workers itself, only about a function to reply with, so it can also
 * run on the main thread where workers are not available, and in tests.
 */
export function createExportService(reply: (response: Response, transfer?: Transferable[]) => void) {
  const sources: Record<string, Source> = {}

  return async function handle(request: Request): Promise<void> {
    if (request.type === 'source') {
      // Exporting only ever reads the bytes.
      sources[request.id] = { id: request.id, name: '', kind: 'pdf', bytes: request.bytes, pageCount: 0 }
      return
    }

    const { requestId } = request
    try {
      const files =
        request.type === 'groups'
          ? await exportGroups(
              request.groups,
              sources,
              (done, total) => reply({ requestId, kind: 'progress', done, total }),
              request.options,
            )
          : [await exportPreview(request.page, request.index, request.total, sources, request.options)]

      // The finished files move across instead of being copied.
      reply({ requestId, kind: 'done', files }, files.map((file) => file.buffer))
    } catch (err) {
      reply({ requestId, kind: 'error', message: err instanceof Error ? err.message : String(err) })
    }
  }
}
