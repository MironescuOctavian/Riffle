// When several files are merged, each one gets its own tint so you can
// tell where a page came from. Hues are spread around the wheel and kept
// away from amber, which is reserved for selection.
const HUES = [250, 150, 322, 215, 25, 290]

export function sourceColor(index: number): string {
  return `oklch(72% 0.15 ${HUES[index % HUES.length]})`
}
