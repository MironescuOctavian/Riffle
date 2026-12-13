export type Range = { start: number; end: number }

// Plenty for any real page. A page that matches more often than this is
// something like a table of dots, and it would only slow the viewer down.
const MAX_PER_PAGE = 500

/**
 * Lower case, without accents, with runs of whitespace made into one space.
 * `starts[i]` and `ends[i]` give the part of the original text that the
 * folded character `i` came from, so matches can be traced back.
 */
function fold(text: string) {
  let folded = ''
  const starts: number[] = []
  const ends: number[] = []

  let i = 0
  for (const ch of text) {
    const at = i
    i += ch.length

    const plain = /\s/.test(ch) ? ' ' : ch.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    for (const unit of plain) {
      // Line breaks and double spaces in the file must not get in the way
      // of a phrase typed with single spaces.
      if (unit === ' ' && folded.endsWith(' ')) {
        ends[ends.length - 1] = i
        continue
      }
      folded += unit
      starts.push(at)
      ends.push(i)
    }
  }
  return { folded, starts, ends }
}

/** The query as it is compared, or an empty string if it has no content. */
export const foldQuery = (query: string) => fold(query).folded.trim()

/**
 * Where `query` occurs in `text`, ignoring case, accents and the amount of
 * whitespace. Ranges are in the original text.
 */
export function findRanges(text: string, query: string): Range[] {
  const needle = foldQuery(query)
  if (needle === '') return []

  const { folded, starts, ends } = fold(text)
  const found: Range[] = []
  let from = 0
  while (found.length < MAX_PER_PAGE) {
    const at = folded.indexOf(needle, from)
    if (at === -1) break
    found.push({ start: starts[at], end: ends[at + needle.length - 1] })
    from = at + needle.length
  }
  return found
}
