const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
]

/** "5 minutes ago", "yesterday". */
export function ago(then: number, now = Date.now()) {
  const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  const gap = then - now
  for (const [unit, size] of units) {
    if (Math.abs(gap) >= size) return format.format(Math.round(gap / size), unit)
  }
  return 'a moment ago'
}
