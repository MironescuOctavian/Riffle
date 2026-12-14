import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Point } from '../lib/marks'
import { makeSignature, type Signature } from '../lib/signature'
import { Modal } from './Modal'
import './SignatureDialog.css'

const PEN = 3

type Props = {
  onClose: () => void
  // `keep` says whether to remember it in this browser.
  onUse: (signature: Signature, keep: boolean) => void
}

// A pad to draw a signature on. Mounted only while it is open.
export function SignatureDialog({ onClose, onUse }: Props) {
  const { t } = useTranslation()
  const canvas = useRef<HTMLCanvasElement>(null)
  const strokes = useRef<Point[][]>([])
  const drawing = useRef(false)
  const [empty, setEmpty] = useState(true)
  const [keep, setKeep] = useState(true)

  // The pad is drawn in CSS pixels, with the canvas itself sharper on
  // screens that have more pixels.
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const ratio = window.devicePixelRatio || 1
    const rect = el.getBoundingClientRect()
    el.width = Math.round(rect.width * ratio)
    el.height = Math.round(rect.height * ratio)
    el.getContext('2d')?.scale(ratio, ratio)
  }, [])

  function paint() {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, el.width, el.height)
    ctx.restore()
    ctx.strokeStyle = '#111111'
    ctx.fillStyle = '#111111'
    ctx.lineWidth = PEN
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const stroke of strokes.current) {
      if (stroke.length === 1) {
        ctx.beginPath()
        ctx.arc(stroke[0][0], stroke[0][1], PEN / 2, 0, Math.PI * 2)
        ctx.fill()
        continue
      }
      ctx.beginPath()
      stroke.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
      ctx.stroke()
    }
  }

  const at = (e: React.PointerEvent): Point => {
    const r = e.currentTarget.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    strokes.current.push([at(e)])
    setEmpty(false)
    paint()
  }

  function move(e: React.PointerEvent) {
    if (!drawing.current) return
    strokes.current[strokes.current.length - 1].push(at(e))
    paint()
  }

  const up = () => {
    drawing.current = false
  }

  function clear() {
    strokes.current = []
    setEmpty(true)
    paint()
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const signature = makeSignature(strokes.current, PEN)
    if (signature) onUse(signature, keep)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t('signature.title')}
      lede={t('signature.lede')}
    >
      <form onSubmit={submit}>
        <canvas
          ref={canvas}
          className="signature-pad"
          aria-label={t('signature.pad')}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
        <label className="check">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          {t('signature.keep')}
        </label>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={clear} disabled={empty}>
            {t('signature.clear')}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn--primary" disabled={empty}>
            {t('signature.use')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
