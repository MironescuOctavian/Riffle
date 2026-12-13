// A PDF is encrypted when its trailer points at an /Encrypt dictionary. The
// trailer is at the end of the file, or at the start in a linearized one, so
// only those two stretches are looked at. That keeps the check cheap for big
// files, and it runs before anything heavier is loaded.
const HEAD = 8 * 1024
const TAIL = 64 * 1024

// "/EncryptMetadata" sits inside the dictionary itself, so it does not count.
const MARKER = /\/Encrypt(?![A-Za-z])/

const latin1 = new TextDecoder('latin1')

export function looksEncrypted(bytes: Uint8Array): boolean {
  if (MARKER.test(latin1.decode(bytes.subarray(0, HEAD)))) return true
  return bytes.length > HEAD && MARKER.test(latin1.decode(bytes.subarray(Math.max(HEAD, bytes.length - TAIL))))
}
