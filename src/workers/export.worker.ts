import type { Request, Response } from '../lib/exportProtocol'
import { createExportService } from '../lib/exportService'

// Builds PDFs away from the page, so a big merge or split does not freeze it.
// All the work is in exportService; this only connects it to messages.
const handle = createExportService((response: Response, transfer = []) => {
  self.postMessage(response, { transfer })
})

self.onmessage = (event: MessageEvent<Request>) => {
  void handle(event.data)
}
