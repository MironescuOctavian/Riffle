import { PDFDocument } from '@cantoo/pdf-lib'

// The regular pdf-lib cannot encrypt, so a finished file is passed through the
// fork that can. Loaded only when a password has been set.

/** The same PDF, needing `password` to open. AES-256. */
export async function protect(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false })
  doc.encrypt({
    userPassword: password,
    ownerPassword: password,
    // The password is what keeps people out. Once in, nothing is held back.
    permissions: {
      printing: 'highResolution',
      modifying: true,
      copying: true,
      annotating: true,
      fillingForms: true,
      contentAccessibility: true,
      documentAssembly: true,
    },
  })
  return doc.save()
}
