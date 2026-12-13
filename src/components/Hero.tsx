import { DropZone } from './DropZone'
import './Hero.css'

type Props = {
  onFiles: (files: File[]) => void
  busy: boolean
  dragging: boolean
}

const THINGS_YOU_CAN_DO = [
  'Merge',
  'Reorder',
  'Rotate',
  'Delete',
  'Duplicate',
  'Images to PDF',
  'Split to ZIP',
  'Undo anything',
]

export function Hero({ onFiles, busy, dragging }: Props) {
  return (
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow">PDF toolkit · Runs in your browser</p>
        <h1>
          Reorder, merge and split <span className="hero-accent">PDF pages.</span>
        </h1>
        <p className="hero-lede">
          Drop in one PDF to rearrange its pages, or several to merge them. Photos and scans
          become pages too. Nothing is uploaded: every step happens on your device.
        </p>

        <DropZone onFiles={onFiles} busy={busy} dragging={dragging} />

        <ul className="hero-chips" aria-label="What you can do">
          {THINGS_YOU_CAN_DO.map((thing) => (
            <li key={thing}>{thing}</li>
          ))}
        </ul>
      </div>

      <PageFan />
    </section>
  )
}

// Three fanned sheets, purely decorative.
function PageFan() {
  return (
    <div className="fan" aria-hidden="true">
      <div className="fan-page fan-back">
        <span className="fan-number mono">01</span>
      </div>
      <div className="fan-page fan-mid">
        <span className="fan-number mono">02</span>
      </div>
      <div className="fan-page fan-front">
        <span className="fan-number mono">03</span>
        <span className="fan-fold" />
      </div>
    </div>
  )
}
