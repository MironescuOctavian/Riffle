const isPdf = (file: File) =>
  file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')

// Dropping a folder's worth of mixed files is normal, so anything that is
// not a PDF is set aside and reported instead of silently vanishing.
export function splitPdfs(files: ArrayLike<File>) {
  const pdfs: File[] = []
  const skipped: string[] = []
  for (const file of Array.from(files)) {
    if (isPdf(file)) pdfs.push(file)
    else skipped.push(file.name)
  }
  return { pdfs, skipped }
}
