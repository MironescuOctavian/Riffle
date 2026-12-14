import i18n from '../i18n'

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
]

/** "5 minutes ago", "yesterday", in the language of the page. */
export function ago(then: number, now = Date.now()) {
  const format = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' })
  const gap = then - now
  for (const [unit, size] of units) {
    if (Math.abs(gap) >= size) return format.format(Math.round(gap / size), unit)
  }
  return i18n.t('restore.moment')
}
