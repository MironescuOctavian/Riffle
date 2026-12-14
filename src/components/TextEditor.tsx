import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { LINE_HEIGHT, textLines } from '../lib/marks'
import { MARK_FONT, measureLine } from '../lib/pageView'

type Props = {
  // Where the top left of the text is, as percentages of the frame.
  left: number
  top: number
  // How far the page is turned, which turns the text with it.
  rotation: number
  size: number
  color: string
  // Screen pixels per point.
  fit: number
  text: string
  invalid: boolean
  onChange: (text: string) => void
  onCommit: () => void
  onCancel: () => void
}

// A text box that sits exactly where the mark will be drawn, in the font
// and size it will have, so what is typed is what ends up on the page.
export function TextEditor({
  left,
  top,
  rotation,
  size,
  color,
  fit,
  text,
  invalid,
  onChange,
  onCommit,
  onCancel,
}: Props) {
  const { t } = useTranslation()
  const box = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])

  const lines = textLines(text)
  const px = size * fit
  const width = Math.max(...lines.map((line) => measureLine(line, px)), 0) + px * 1.5 + 4

  return (
    <textarea
      ref={box}
      className={invalid ? 'text-editor text-editor--invalid' : 'text-editor'}
      style={{
        left: `${left}%`,
        top: `${top}%`,
        width,
        height: lines.length * LINE_HEIGHT * px + 2,
        font: `${px}px/${LINE_HEIGHT} ${MARK_FONT}`,
        color,
        rotate: `${rotation}deg`,
      }}
      value={text}
      rows={lines.length}
      spellCheck={false}
      aria-label={t('viewer.textLabel')}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onCommit}
      // Nothing typed here should reach the viewer's own shortcuts, such as
      // the arrow keys that change page.
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          onCancel()
        } else if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          onCommit()
        }
      }}
    />
  )
}
