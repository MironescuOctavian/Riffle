import { useEffect, useId, useRef, type ReactNode } from 'react'
import './Modal.css'

type Props = {
  open: boolean
  onClose: () => void
  title: string
  lede?: string
  // While work is running the dialog cannot be dismissed.
  busy?: boolean
  // For dialogs that sit a form beside a preview.
  wide?: boolean
  children: ReactNode
}

// A thin wrapper over the native <dialog> element, which already provides
// the focus trap, the backdrop and closing with Escape.
export function Modal({ open, onClose, title, lede, busy = false, wide = false, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      className={wide ? 'modal modal--wide' : 'modal'}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => busy && e.preventDefault()}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === dialog.current && !busy) onClose()
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {lede && <p className="modal-lede">{lede}</p>}
      {children}
    </dialog>
  )
}
