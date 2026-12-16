export type FileKind = 'pdf' | 'jpeg' | 'png' | 'image'


// Anything that is not a JPEG or PNG is redrawn as one before it goes into a PDF.
const IMAGE_EXTENSIONS = ['webp', 'gif', 'bmp', 'avif', 'svg', 'heic', 'heif']
const IMAGE_TYPES = ['image/webp', 'image/gif', 'image/bmp', 'image/avif', 'image/svg+xml', 'image/heic', 'image/heif']

const extension = (name: string) => name.toLowerCase().split('.').pop() ?? ''

export const isSvg = (file: Pick<File, 'name' | 'type'>) =>
  file.type === 'image/svg+xml' || extension(file.name) === 'svg'

export const isHeic = (file: Pick<File, 'name' | 'type'>) =>
  /hei[cf]/i.test(file.type) || ['heic', 'heif'].includes(extension(file.name))

// Both the MIME type and the extension are checked, because dropped files
// sometimes arrive with an empty type.
export function fileKind(file: Pick<File, 'name' | 'type'>): FileKind | null {
  const type = file.type.toLowerCase()
  const ext = file.name.toLowerCase().split('.').pop() ?? ''

  if (type === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (type === 'image/jpeg' || ext === 'jpg' || ext === 'jpeg') return 'jpeg'
  if (type === 'image/png' || ext === 'png') return 'png'
  if (IMAGE_TYPES.includes(type) || IMAGE_EXTENSIONS.includes(ext)) return 'image'
  return null
}

// What the file picker should offer.
export const ACCEPT = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  ...IMAGE_TYPES,
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  ...IMAGE_EXTENSIONS.map((e) => `.${e}`),
].join(',')

// Dropping a mixed folder is normal, so what cannot be used is set aside
// and reported instead of silently vanishing.
export function sortFiles(files: ArrayLike<File>) {
  const accepted: File[] = []
  const skipped: string[] = []
  for (const file of Array.from(files)) {
    if (fileKind(file)) accepted.push(file)
    else skipped.push(file.name)
  }
  return { accepted, skipped }
}
