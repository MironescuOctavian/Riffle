import type { CSSProperties, ReactNode } from 'react'
import './Backdrop.css'

/*
 * The desk behind the page: two pools of warm light and loose sheets down the
 * sides, each with something done to it that the app can do. Pure decoration,
 * hidden from screen readers and from the pointer.
 */

// Lines of "text": how far down each starts and how wide it is, out of 100.
const lines = (from: number, widths: number[]) =>
  widths.map((width, i) => <rect key={from + i * 8} className="sheet-ink" x="12" y={from + i * 8} width={width} height="3" rx="1.5" />)

const SHEETS: Record<string, ReactNode> = {
  // A letter with a highlight and a signature.
  signed: (
    <>
      {lines(30, [72, 76, 68])}
      <rect className="sheet-mark" x="10" y="51" width="50" height="7" />
      {lines(53, [46, 74, 70, 40])}
      <path className="sheet-pen" d="M14 112c5-2 7-14 10-14 3 0 0 15 4 15 4 0 5-10 9-10 4 0 1 9 6 9s7-5 14-6c4-1 8 0 12 1" />
      <rect className="sheet-rule" x="12" y="118" width="46" height="0.8" />
    </>
  ),
  // A form with something blacked out.
  redacted: (
    <>
      {lines(30, [40, 66])}
      <rect className="sheet-redact" x="12" y="46" width="58" height="7" />
      {lines(60, [74, 70])}
      <rect className="sheet-redact" x="12" y="76" width="34" height="7" />
      {lines(90, [76, 62, 72, 30])}
    </>
  ),
  // An invoice, with its table.
  table: (
    <>
      {lines(30, [30, 44])}
      {[52, 64, 76, 88].map((y) => (
        <g key={y}>
          <rect className="sheet-rule" x="12" y={y} width="76" height="0.8" />
          <rect className="sheet-ink" x="12" y={y + 5} width="36" height="3" rx="1.5" />
          <rect className="sheet-ink" x="72" y={y + 5} width="16" height="3" rx="1.5" />
        </g>
      ))}
      <rect className="sheet-rule" x="12" y="100" width="76" height="1.6" />
      <rect className="sheet-mark" x="66" y="106" width="22" height="8" />
    </>
  ),
  // A stamped report with a picture in it.
  stamped: (
    <>
      <rect className="sheet-figure" x="12" y="28" width="76" height="40" rx="2" />
      <path className="sheet-rule-line" d="M12 66l22-22 16 15 12-10 26 19" />
      {lines(76, [76, 70, 74, 52])}
      <g transform="rotate(-18 62 112)">
        <rect className="sheet-stamp" x="40" y="104" width="44" height="16" rx="3" />
        <rect className="sheet-mark" x="46" y="110" width="32" height="4" rx="2" />
      </g>
    </>
  ),
}

type Placed = {
  kind: keyof typeof SHEETS
  side: 'start' | 'end'
  top: string
  inset: string
  width: string
  turn: number
}

const PLACED: Placed[] = [
  { kind: 'signed', side: 'end', top: '5.5rem', inset: '-2.5rem', width: '11.5rem', turn: 9 },
  { kind: 'table', side: 'end', top: '17rem', inset: '9%', width: '9rem', turn: -7 },
  { kind: 'redacted', side: 'end', top: '33rem', inset: '-1rem', width: '12rem', turn: 13 },
  { kind: 'stamped', side: 'end', top: '48rem', inset: '14%', width: '9.5rem', turn: -11 },
  { kind: 'redacted', side: 'start', top: '9rem', inset: '-5.5rem', width: '10rem', turn: -12 },
  { kind: 'stamped', side: 'start', top: '30rem', inset: '-4rem', width: '9rem', turn: 8 },
  { kind: 'table', side: 'start', top: '50rem', inset: '-4.5rem', width: '10.5rem', turn: -6 },
]

export function Backdrop({ quiet = false }: { quiet?: boolean }) {
  return (
    <div className={quiet ? 'backdrop backdrop--quiet' : 'backdrop'} aria-hidden="true">
      {PLACED.map(({ kind, side, top, inset, width, turn }, i) => (
        <svg
          key={i}
          className={`sheet sheet--${side}`}
          viewBox="0 0 100 141"
          style={
            {
              top,
              width,
              [side === 'end' ? 'insetInlineEnd' : 'insetInlineStart']: inset,
              '--turn': `${turn}deg`,
              '--i': i,
            } as CSSProperties
          }
        >
          {/* The paper, with its top corner folded over. */}
          <path className="sheet-paper" d="M4 1h76l19 19v116a4 4 0 0 1-4 4H4a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z" />
          <path className="sheet-fold" d="M80 1v15a4 4 0 0 0 4 4h15z" />
          <rect className="sheet-title" x="12" y="13" width="44" height="6" rx="1.5" />
          {SHEETS[kind]}
        </svg>
      ))}
    </div>
  )
}
